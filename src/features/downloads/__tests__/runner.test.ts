/**
 * The queue of downloads, with the real reducer and faked native code.
 */

/**
 * Internal dependencies
 */
import reducer, {
	enqueue,
	finishItem,
	interruptItems,
	removeItems,
	removeLeftover,
	restore,
	updateItem,
} from '../slice';
import { createRunner, RunnerNative } from '../runner';
import { getStaleZips } from '../storage';
import type { DownloadJob } from '../types';

const VOLUME = '/storage/emulated/0/media';

const job = (id: string, kind: DownloadJob['kind'] = 'zip'): DownloadJob => ({
	id,
	title: id,
	url: `https://example.org/${id}.zip`,
	kind,
	folder: 'mapfiles',
	date: '2026-12-02T05:59',
	size: 10,
	category: 'map',
});

const setup = (native: Partial<RunnerNative> = {}, saved = async () => {}) => {
	let state = reducer(undefined, { type: 'init' });
	let isBlocked = false;
	const calls: string[] = [];
	const fake: RunnerNative = {
		download: jest.fn(async (id) => calls.push(`download ${id}`)),
		unpack: jest.fn(async (id) => {
			calls.push(`unpack ${id}`);
			return [`${VOLUME}/mapfiles/${id}.map`];
		}),
		cancel: jest.fn(),
		deleteDownload: jest.fn(async () => true),
		...native,
	};
	const end = jest.fn(async () => {});
	const runner = createRunner({
		native: fake,
		getItems: () => state.items,
		isBlocked: () => isBlocked,
		update: (changes) => (state = reducer(state, updateItem(changes))),
		remove: (ids) => (state = reducer(state, removeItems(ids))),
		interruptItems: (ids, error) => (state = reducer(state, interruptItems({ ids, error }))),
		finish: (record, leftover) => {
			state = reducer(state, finishItem(record, leftover));
			return saved();
		},
		forgetLeftover: (path) => (state = reducer(state, removeLeftover(path))),
		getRedirectHosts: (url) => [`files.of.${url.split('/')[2]}`],
		startTask: async () => ({ taskId: 1, setTitle: async () => {}, end }),
	});
	return {
		runner,
		native: fake,
		calls,
		end,
		add: (j: DownloadJob) => (state = reducer(state, enqueue([{ job: j, volume: VOLUME }]))),
		block: () => (isBlocked = true),
		state: () => state,
	};
};

/** A native call that waits until the test settles it. */
const pending = <T>() => {
	let resolve!: (value: T) => void;
	let reject!: (reason: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
};

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('the download queue', () => {
	it('downloads and unpacks one after the other', async () => {
		const t = setup();
		t.add(job('a'));
		t.add(job('b', 'file'));

		await t.runner.run();

		expect(t.calls).toEqual([
			'download a',
			'unpack a',
			'download b',
		]);
		expect(t.state().items).toEqual([]);
		expect(t.state().completed).toEqual(['a', 'b']);
		expect(t.state().installed.a?.paths).toEqual([`${VOLUME}/mapfiles/a.map`]);
		expect(t.native.deleteDownload).toHaveBeenCalledTimes(1);
		// One notification for the whole queue.
		expect(t.end).toHaveBeenCalledTimes(1);
	});

	it('tells which other hosts may answer', async () => {
		const t = setup();
		t.add(job('a'));

		await t.runner.run();

		expect(t.native.download).toHaveBeenCalledWith(
			'a',
			'https://example.org/a.zip',
			expect.any(String),
			1,
			['files.of.example.org']
		);
	});

	it('records a finished zip before it deletes it', async () => {
		const saved = pending<void>();
		const t = setup({}, () => saved.promise);
		t.add(job('a'));
		const running = t.runner.run();
		await tick();

		expect(t.state().installed.a).toBeDefined();
		expect(t.state().leftovers).toEqual([`${VOLUME}/mapfiles/.a.zip`]);
		// The record is not on the storage yet.
		expect(t.native.deleteDownload).not.toHaveBeenCalled();

		saved.resolve();
		await running;

		expect(t.native.deleteDownload).toHaveBeenCalledWith(`${VOLUME}/mapfiles/.a.zip`, true);
		expect(t.state().leftovers).toEqual([]);
	});

	it('keeps the zip when the record could not be written', async () => {
		const t = setup({}, () => Promise.reject(new Error('full')));
		t.add(job('a'));

		await t.runner.run();

		expect(t.native.deleteDownload).not.toHaveBeenCalled();
		expect(t.state().installed.a).toBeDefined();
	});

	it('does not add a download twice', () => {
		const t = setup();
		t.add(job('a'));
		t.add(job('a'));

		expect(t.state().items).toHaveLength(1);
	});

	it('keeps a broken download to be continued', async () => {
		const download = jest.fn().mockRejectedValueOnce({ code: 'NETWORK' });
		const t = setup({ download });
		t.add(job('a'));

		await t.runner.run();

		expect(t.state().items[0]).toMatchObject({ status: 'interrupted', error: 'NETWORK' });
		expect(t.native.deleteDownload).not.toHaveBeenCalled();

		download.mockResolvedValue(true);
		t.add(job('a'));
		await t.runner.run();

		expect(t.state().installed.a).toBeDefined();
	});

	it('only unpacks again when the download was complete', async () => {
		const unpack = jest.fn().mockRejectedValueOnce({ code: 'NO_SPACE' });
		const t = setup({ unpack });
		t.add(job('a'));

		await t.runner.run();

		expect(t.state().items[0]).toMatchObject({
			status: 'failed',
			error: 'NO_SPACE',
			isDownloaded: true,
		});
	});

	it('deletes a broken zip', async () => {
		const t = setup({ unpack: jest.fn().mockRejectedValue({ code: 'BROKEN_ZIP' }) });
		t.add(job('a'));

		await t.runner.run();

		expect(t.native.deleteDownload).toHaveBeenCalled();
		expect(t.state().items[0]).toMatchObject({ status: 'failed', isDownloaded: false });
	});

	it('deletes what a cancelled download has', async () => {
		const call = pending<unknown>();
		const t = setup({ download: jest.fn(() => call.promise) });
		t.add(job('a'));
		const running = t.runner.run();
		await tick();

		await t.runner.cancel(['a']);
		expect(t.native.cancel).toHaveBeenCalledWith('a');
		call.reject({ code: 'CANCELLED' });
		await running;

		expect(t.state().items).toEqual([]);
		expect(t.state().installed).toEqual({});
		expect(t.native.deleteDownload).toHaveBeenCalled();
	});

	it('does not try the others without a connection', async () => {
		const download = jest.fn().mockRejectedValue({ code: 'NETWORK' });
		const t = setup({ download });
		t.add(job('a'));
		t.add(job('b'));

		await t.runner.run();

		expect(download).toHaveBeenCalledTimes(1);
		expect(t.state().items.map(({ status }) => status)).toEqual([
			'interrupted',
			'interrupted',
		]);
	});

	it.each([
		['zip', true],
		['file', false],
	] as const)('cancelling a %s only removes a zip as a whole', async (kind, isZip) => {
		const t = setup({ download: jest.fn().mockRejectedValue({ code: 'NETWORK' }) });
		t.add(job('a', kind));
		await t.runner.run();

		await t.runner.cancel(['a']);

		expect(t.native.deleteDownload).toHaveBeenCalledWith(expect.any(String), isZip);
	});

	it('deletes the parts of a download that waits to be continued', async () => {
		const t = setup({ download: jest.fn().mockRejectedValue({ code: 'NETWORK' }) });
		t.add(job('a'));
		await t.runner.run();
		t.add(job('a'));

		await t.runner.cancel(['a']);

		expect(t.native.deleteDownload).toHaveBeenCalledWith(`${VOLUME}/mapfiles/.a.zip`, true);
	});

	it('stops the running one before it deletes the others', async () => {
		const call = pending<unknown>();
		const deletion = pending<unknown>();
		const t = setup({
			download: jest.fn(() => call.promise),
			deleteDownload: jest.fn(() => deletion.promise),
		});
		t.add(job('a'));
		t.add(job('b'));
		const running = t.runner.run();
		await tick();

		// The running one is the last in the list of what to cancel.
		const cancelling = t.runner.cancel(['b', 'a']);
		expect(t.native.cancel).toHaveBeenCalledWith('a');

		// It finishes while the others are still being deleted.
		call.resolve(true);
		await tick();
		expect(t.state().installed).toEqual({});

		deletion.resolve(true);
		await Promise.all([cancelling, running]);
		expect(t.state().items).toEqual([]);
	});

	it('interrupts everything, keeping what is there', async () => {
		const call = pending<unknown>();
		const t = setup({ download: jest.fn(() => call.promise) });
		t.add(job('a'));
		t.add(job('b'));
		const running = t.runner.run();
		await tick();

		t.block();
		t.runner.interrupt();
		call.reject({ code: 'CANCELLED' });
		await running;

		expect(t.state().items.map(({ status }) => status)).toEqual([
			'interrupted',
			'interrupted',
		]);
		expect(t.native.deleteDownload).not.toHaveBeenCalled();
	});

	it('starts nothing while blocked', async () => {
		const t = setup();
		t.add(job('a'));
		t.block();

		await t.runner.run();

		expect(t.native.download).not.toHaveBeenCalled();
	});

	it('does not go on by itself after a start of the app', () => {
		const state = reducer(
			undefined,
			restore({
				items: [
					{ job: job('a'), volume: VOLUME, status: 'downloading' },
					{ job: job('b'), volume: VOLUME, status: 'failed' },
				],
			})
		);

		expect(state.items.map(({ status }) => status)).toEqual(['interrupted', 'failed']);
	});
});

describe('zips left behind', () => {
	const zip = (id: string) => `${VOLUME}/mapfiles/.${id}.zip`;

	it('are deleted at the next start, unless a download uses the file', () => {
		const items = [{ job: job('b'), volume: VOLUME, status: 'interrupted' as const }];

		expect(getStaleZips([zip('a'), zip('b')], items)).toEqual([zip('a')]);
	});
});
