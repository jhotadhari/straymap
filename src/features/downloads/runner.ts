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
	download: (id: string, url: string, target: string, taskId: number) => Promise<unknown>;
	unpack: (id: string, zip: string, destDir: string, taskId: number) => Promise<string[]>;
	cancel: (id: string) => void;
	deleteDownload: (target: string) => Promise<unknown>;
}

export interface RunnerDeps {
	native: RunnerNative;
	getItems: () => DownloadItem[];
	isBlocked: () => boolean;
	update: (changes: { id: string } & Partial<Omit<DownloadItem, 'job'>>) => void;
	remove: (id: string) => void;
	finish: (record: InstalledRecord) => void;
	/** Shows the notification that keeps the app alive; returns how to end it. */
	startTask: (title: string) => Promise<{ taskId: number; end: () => Promise<unknown> }>;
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

	const runItem = async ({ job, volume, isDownloaded }: DownloadItem) => {
		const { id } = job;
		const target = getTargetPath(volume, job);
		activeId = id;
		let task: Awaited<ReturnType<RunnerDeps['startTask']>> | undefined;
		// Interrupted or removed in the meantime: don't go on.
		const isStopped = () => removed.has(id) || deps.isBlocked();
		try {
			task = await deps.startTask(job.title);
			if (isStopped()) {
				throw { code: 'CANCELLED' };
			}
			if (!isDownloaded) {
				deps.update({ id, status: 'downloading', error: undefined });
				await native.download(id, job.url, target, task.taskId);
				deps.update({ id, isDownloaded: true });
			}
			let paths = [target];
			if (job.kind === 'zip') {
				if (removed.has(id)) {
					throw { code: 'CANCELLED' };
				}
				deps.update({ id, status: 'unpacking', error: undefined });
				paths = await native.unpack(id, target, getDestDir(volume, job), task.taskId);
				await native.deleteDownload(target);
			}
			if (!removed.has(id)) {
				deps.finish({ job, paths });
			}
		} catch (err) {
			const code = getErrorCode(err);
			if (removed.has(id)) {
				await native.deleteDownload(target).catch(deps.onError);
			} else if (code === 'BROKEN_ZIP' || code === 'UNSAFE_ENTRY') {
				// Trying again has to download again.
				await native.deleteDownload(target).catch(deps.onError);
				deps.update({ id, status: 'failed', isDownloaded: false, error: code });
			} else if (code === 'CANCELLED' || code === 'NETWORK') {
				deps.update({ id, status: 'interrupted', error: code });
			} else {
				deps.update({ id, status: 'failed', error: code });
			}
			if (code !== 'CANCELLED') {
				deps.onError?.(err);
			}
		} finally {
			removed.delete(id);
			activeId = undefined;
			await task?.end().catch(deps.onError);
		}
	};

	/** Starts working through the queue, if that isn't happening already. */
	const run = async () => {
		if (isRunning) {
			return;
		}
		isRunning = true;
		try {
			let next;
			while (
				!deps.isBlocked() &&
				(next = deps.getItems().find(({ status }) => status === 'queued'))
			) {
				await runItem(next);
			}
		} finally {
			isRunning = false;
		}
	};

	/** Cancels a download and deletes what it has so far. */
	const cancel = async (id: string) => {
		const item = deps.getItems().find(({ job }) => job.id === id);
		if (!item) {
			return;
		}
		deps.remove(id);
		if (activeId === id) {
			removed.add(id);
			native.cancel(id);
		} else {
			await native.deleteDownload(getTargetPath(item.volume, item.job)).catch(deps.onError);
		}
	};

	/** Stops everything that is waiting or running; all of it can be continued. */
	const interrupt = () => {
		for (const { job, status } of deps.getItems()) {
			if (status === 'queued') {
				deps.update({ id: job.id, status: 'interrupted' });
			}
		}
		if (activeId) {
			native.cancel(activeId);
		}
	};

	return { run, cancel, interrupt };
};
