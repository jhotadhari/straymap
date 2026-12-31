/**
 * Works through the queue, one download at a time. The native code and the
 * store come in from outside, so that this can be tested.
 */

/**
 * Internal dependencies
 */
import { getDestDir, getTargetPath } from './storage';
import type { DownloadErrorCode, DownloadItem, InstalledRecord } from './types';

export interface RunnerNative {
	download: (
		id: string,
		url: string,
		target: string,
		taskId: number,
		redirectHosts: string[]
	) => Promise<unknown>;
	unpack: (id: string, zip: string, destDir: string, taskId: number) => Promise<string[]>;
	cancel: (id: string) => void;
	deleteDownload: (target: string, isZip: boolean) => Promise<unknown>;
}

export interface Task {
	taskId: number;
	setTitle: (title: string) => Promise<unknown>;
	end: () => Promise<unknown>;
}

export interface RunnerDeps {
	native: RunnerNative;
	getItems: () => DownloadItem[];
	isBlocked: () => boolean;
	/** Other hosts that may answer for an address. */
	getRedirectHosts: (url: string) => string[];
	update: (changes: { id: string } & Partial<Omit<DownloadItem, 'job'>>) => void;
	remove: (ids: string[]) => void;
	interruptItems: (ids: string[], error?: DownloadErrorCode) => void;
	/**
	 * Records a finished download, and the zip that is to be deleted. Resolves
	 * once that is on the storage.
	 */
	finish: (record: InstalledRecord, leftover?: string) => Promise<unknown>;
	forgetLeftover: (path: string) => void;
	/**
	 * Shows the notification that keeps the app alive. One for the whole
	 * queue: Android doesn't allow to start a new one in the background.
	 */
	startTask: () => Promise<Task>;
	onError?: (err: unknown) => void;
}

const ERROR_CODES: readonly string[] = [
	'NETWORK',
	'HTTP',
	'NO_SPACE',
	'CANCELLED',
	'BROKEN_ZIP',
	'UNSAFE_ENTRY',
	'FILE',
] satisfies DownloadErrorCode[];

const getErrorCode = (err: unknown): DownloadErrorCode => {
	const code = (err as { code?: string } | undefined)?.code;
	return code && ERROR_CODES.includes(code) ? (code as DownloadErrorCode) : 'FILE';
};

export const createRunner = (deps: RunnerDeps) => {
	const { native } = deps;
	let isRunning = false;
	/** What the user cancelled while it was running. */
	const removed = new Set<string>();
	let activeId: string | undefined;

	const stopQueued = (error?: DownloadErrorCode) => {
		const ids = deps
			.getItems()
			.filter(({ status }) => status === 'queued')
			.map(({ job }) => job.id);
		deps.interruptItems(ids, error);
	};

	const runItem = async ({ job, volume, isDownloaded }: DownloadItem, task: Task) => {
		const { id } = job;
		const target = getTargetPath(volume, job);
		activeId = id;
		// Interrupted or removed in the meantime: don't go on.
		const isStopped = () => removed.has(id) || deps.isBlocked();
		try {
			await task.setTitle(job.title).catch(deps.onError);
			if (isStopped()) {
				throw { code: 'CANCELLED' };
			}
			if (!isDownloaded) {
				deps.update({ id, status: 'downloading', error: undefined });
				await native.download(
					id,
					job.url,
					target,
					task.taskId,
					deps.getRedirectHosts(job.url)
				);
				deps.update({ id, isDownloaded: true });
			}
			let paths = [target];
			if (job.kind === 'zip') {
				if (removed.has(id)) {
					throw { code: 'CANCELLED' };
				}
				deps.update({ id, status: 'unpacking', error: undefined });
				paths = await native.unpack(id, target, getDestDir(volume, job), task.taskId);
			}
			const zip = job.kind === 'zip' ? target : undefined;
			const isKept = !removed.has(id);
			// Recorded first: ended in between, the app deletes the zip at its
			// next start instead of downloading the file again.
			if (isKept) {
				await deps.finish({ job, paths }, zip);
			}
			if (zip) {
				await native.deleteDownload(zip, true);
				if (isKept) {
					deps.forgetLeftover(zip);
				}
			}
		} catch (err) {
			const code = getErrorCode(err);
			if (removed.has(id)) {
				await native.deleteDownload(target, job.kind === 'zip').catch(deps.onError);
			} else if (code === 'BROKEN_ZIP' || code === 'UNSAFE_ENTRY') {
				// Trying again has to download again.
				await native.deleteDownload(target, job.kind === 'zip').catch(deps.onError);
				deps.update({ id, status: 'failed', isDownloaded: false, error: code });
			} else if (code === 'CANCELLED') {
				deps.update({ id, status: 'interrupted', error: code });
			} else if (code === 'NETWORK') {
				deps.update({ id, status: 'interrupted', error: code });
				// The others would fail too, each after a timeout.
				stopQueued(code);
			} else {
				deps.update({ id, status: 'failed', error: code });
			}
			if (code !== 'CANCELLED') {
				deps.onError?.(err);
			}
		} finally {
			removed.delete(id);
			activeId = undefined;
		}
	};

	const getNext = () =>
		deps.isBlocked() ? undefined : deps.getItems().find(({ status }) => status === 'queued');

	/** Starts working through the queue, if that isn't happening already. */
	const run = async () => {
		if (isRunning) {
			return;
		}
		isRunning = true;
		try {
			// Again, if something was added while the task ended.
			while (getNext()) {
				const task = await deps.startTask();
				try {
					let next;
					while ((next = getNext())) {
						await runItem(next, task);
					}
				} finally {
					await task.end().catch(deps.onError);
				}
			}
		} catch (err) {
			deps.onError?.(err);
			interrupt();
		} finally {
			isRunning = false;
		}
	};

	/** Cancels downloads and deletes what they have so far. */
	const cancel = async (ids: string[]) => {
		const wanted = new Set(ids);
		const items = deps.getItems().filter(({ job }) => wanted.has(job.id));
		if (!items.length) {
			return;
		}
		// Before anything is awaited: it must not finish as if nothing happened.
		const isActive = (id: string) => id === activeId;
		const active = items.find(({ job }) => isActive(job.id))?.job.id;
		if (active) {
			removed.add(active);
			native.cancel(active);
		}
		deps.remove(items.map(({ job }) => job.id));
		// Also what only waited: it can have parts from before.
		for (const { job, volume } of items) {
			if (job.id !== active) {
				await native
					.deleteDownload(getTargetPath(volume, job), job.kind === 'zip')
					.catch(deps.onError);
			}
		}
	};

	/** Stops everything that is waiting or running; all of it can be continued. */
	const interrupt = () => {
		stopQueued();
		if (activeId) {
			native.cancel(activeId);
		}
	};

	return { run, cancel, interrupt };
};
