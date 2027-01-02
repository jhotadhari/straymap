/**
 * The commands `get`, `wait`, `open`, `close` and `ui` of `state`. The store
 * slices, their saving and the drawer handle are real.
 */

/**
 * External dependencies
 */
import { configureStore } from '@reduxjs/toolkit';
import DefaultPreference from 'react-native-default-preference';

/**
 * Internal dependencies
 */
import { createCommandHandler, LOG_PREFIX } from '../handler';
import { maskUrls, MAX_LINE_BYTES, utf8Length } from '../getValue';
import { DrawerHandleSide, getDrawerHandle, registerDrawerHandles } from '../../lib/drawerHandles';
import { getIsDialogOpen, registerOpenDialog } from '../../lib/openDialogs';
import { listenerMiddleware } from '../../store/listenerMiddleware';
import uiReducer, { addBusyKey, removeBusyKey, setUiItemKeys } from '../../features/ui/slice';
import drawersReducer, {
	setInitialized as setDrawersInitialized,
} from '../../features/drawers/slice';
import bottomDrawerReducer, {
	setInitialized as setBottomDrawerInitialized,
} from '../../features/bottomDrawer/slice';
import view3dReducer from '../../features/view3d/slice';
import gnssReducer from '../../features/gnss/slice';
import '../../features/drawers/connectStorage';
import '../../features/bottomDrawer/connectStorage';

const PAGES = [
	'settings',
	'maps',
	'downloads',
	'linesBrowser',
	'import',
	'chartFullscreen',
	'brandNew',
];

const createStore = (baseMap: object) =>
	configureStore({
		reducer: {
			ui: uiReducer,
			drawers: drawersReducer,
			bottomDrawer: bottomDrawerReducer,
			view3d: view3dReducer,
			gnss: gnssReducer,
			baseMap: (state: object = baseMap) => state,
		},
		middleware: (getDefaultMiddleware) =>
			getDefaultMiddleware({ serializableCheck: false }).prepend(
				listenerMiddleware.middleware
			),
	});

/** A drawer which is moved a few checks after it was told to. */
const createDrawer = () => {
	let isOpen = false;
	let next = false;
	let delay = 0;
	return {
		expand: jest.fn((expanded: boolean) => {
			next = expanded;
			delay = 2;
		}),
		getIsFullyCollapsed: () => {
			if (delay && !--delay) {
				isOpen = next;
			}
			return !isOpen;
		},
	};
};

let cleanup: () => void;

const setup = ({ baseMap = {} }: { baseMap?: object } = {}) => {
	const store = createStore({ hgtDirPath: '/dem', ...baseMap });
	store.dispatch(setDrawersInitialized(true));
	store.dispatch(setBottomDrawerInitialized(true));
	const drawers = { left: createDrawer(), right: createDrawer(), bottom: createDrawer() };
	cleanup = registerDrawerHandles(drawers);
	const lines: string[] = [];
	const answers: any[] = [];
	let time = 0;
	let zoom = 1;
	let isMoving = false;
	const map = {
		jumpTo: jest.fn(async () => {}),
		getPosition: jest.fn(async () => ({
			center: [1, 2],
			zoomLevel: isMoving ? zoom++ : zoom,
			bearing: 0,
			tilt: 0,
		})),
	};
	const getMap = jest.fn((): typeof map | null => map);
	const wait = jest.fn(async (ms: number) => {
		time += ms;
	});
	/** Timers of the time limit, which a test can let run out. */
	const timers = new Set<() => void>();
	const getIsFetching = jest.fn(() => false);
	const handle = createCommandHandler({
		getMap,
		store: store as any,
		log: (line) => {
			lines.push(line);
			answers.push(JSON.parse(line.slice(LOG_PREFIX.length)));
		},
		requestFrame: () => {},
		wait,
		now: () => time,
		getIsFetching,
		setTimer: (callback) => {
			timers.add(callback);
			return () => timers.delete(callback);
		},
		getDrawer: getDrawerHandle,
		getIsDialogOpen,
		getPageKeys: () => PAGES,
		getPanelKeys: () => [
			'lines',
			'maps',
			'routing',
			'follow',
			'settingsHandle',
		],
		getTabKeys: () => ['chart:line:1'],
	});
	const run = async (command: string) => {
		await handle(`straymaptest://${command}`);
		return answers[answers.length - 1];
	};
	return {
		store,
		drawers,
		lines,
		run,
		wait,
		getMap,
		map,
		timers,
		getIsFetching,
		handle,
		answers,
		setMoving: (value: boolean) => (isMoving = value),
	};
};

/** Only the saving of the two drawers is wired here. */
const savedKeys = () => (DefaultPreference.set as jest.Mock).mock.calls.map(([key]) => key);

beforeEach(() => jest.clearAllMocks());
afterEach(() => cleanup?.());

describe('get', () => {
	it('reads by path, also from arrays', async () => {
		const { run, store } = setup();
		store.dispatch(setUiItemKeys(['settings', 'maps']));
		expect(await run('get?n=3&path=ui.uiItemKeys')).toEqual({
			n: 3,
			command: 'get',
			ok: true,
			path: 'ui.uiItemKeys',
			value: ['settings', 'maps'],
		});
		expect((await run('get?path=ui.uiItemKeys.1')).value).toBe('maps');
		expect((await run('get?path=bottomDrawer.activeKey')).value).toBe('[undefined]');
	});

	it.each([
		'',
		'path=',
		'path=.',
		'path=nothing',
		'path=ui.nothing',
		'path=ui.',
		'path=ui..busyKeys',
		'path=__proto__',
		'path=ui.constructor',
		'path=ui.__proto__.constructor',
		'path=ui.uiItemKeys.length',
		'path=ui.uiItemKeys.0',
		'path=ui.uiItemKeys.push',
		'path=baseMap.hgtDirPath.length',
	])('refuses "%s"', async (query) => {
		const { run } = setup();
		const answer = await run(`get?${query}`);
		expect(answer.ok).toBe(false);
		expect(answer).not.toHaveProperty('value');
	});

	it.each([
		'a',
		'"',
		'ä',
		'€',
		'🗺',
		'\n',
	])('cuts a long value of "%s" to a line of the log', async (character) => {
		const text = character.repeat(5000);
		const { run, lines } = setup({ baseMap: { long: { text } } });
		const answer = await run(`get?n=1&path=baseMap.long`);
		expect(answer).toMatchObject({ ok: true, isCut: true, path: 'baseMap.long' });
		expect(JSON.stringify({ text }).startsWith(answer.value)).toBe(true);
		const bytes = utf8Length(lines[0]!);
		expect(bytes).toBeLessThanOrEqual(MAX_LINE_BYTES);
		expect(bytes).toBeGreaterThan(MAX_LINE_BYTES - 10);
		expect(bytes).toBe(Buffer.byteLength(lines[0]!, 'utf8'));
	});

	it('masks user info and query of URLs, also inside values and texts', async () => {
		const { run } = setup({
			baseMap: {
				layers: [
					{
						url: 'https://user:secret@tiles.example.org/{z}/{x}/{y}.png?key=secret&v=2',
						note: 'from http://example.org/a?token=secret and ftp://secret@example.org',
					},
				],
				byUrl: { 'https://example.org/?key=secret': 1 },
			},
		});
		expect((await run('get?path=baseMap.layers')).value).toEqual([
			{
				url: 'https://***@tiles.example.org/{z}/{x}/{y}.png?***',
				note: 'from http://example.org/a?*** and ftp://***@example.org',
			},
		]);
		expect((await run('get?path=baseMap.byUrl')).value).toEqual({
			'https://example.org/?***': 1,
		});
		expect((await run('get?path=baseMap.layers.0.url')).value).not.toContain('secret');
	});

	it('masks the fragment of a URL', async () => {
		const { run } = setup({
			baseMap: {
				texts: [
					'https://example.org/map#key=secret',
					'https://example.org/map?a=1#secret',
				],
			},
		});
		expect((await run('get?path=baseMap.texts')).value).toEqual([
			'https://example.org/map#***',
			'https://example.org/map?***',
		]);
	});

	it.each([
		'a.',
		'a+',
		'a-',
		'a://',
		'a://b@',
	])('stays fast for a long text of "%s"', (part) => {
		const text = part.repeat(100000 / part.length);
		const start = Date.now();
		maskUrls(text);
		// Seconds without the limit of the scheme.
		expect(Date.now() - start).toBeLessThan(1000);
	});

	it('leaves other texts alone', async () => {
		const texts = [
			'https://tiles.example.org/{z}/{x}/{y}.png',
			'/storage/maps?a=b',
			'why? a@b',
			'content://provider/tree/primary%3Amaps',
		];
		const { run } = setup({ baseMap: { texts } });
		expect((await run('get?path=baseMap.texts')).value).toEqual(texts);
	});

	it('says what JSON cannot hold', async () => {
		const { run } = setup({
			baseMap: {
				odd: {
					list: [
						NaN,
						Infinity,
						-Infinity,
						undefined,
						() => {},
						null,
					],
					missing: undefined,
					date: new Date(0),
				},
			},
		});
		expect((await run('get?path=baseMap.odd')).value).toEqual({
			list: [
				'[NaN]',
				'[Infinity]',
				'[-Infinity]',
				'[undefined]',
				'[function]',
				null,
			],
			missing: '[undefined]',
			date: '1970-01-01T00:00:00.000Z',
		});
		expect((await run('get?path=baseMap.odd.list.0')).value).toBe('[NaN]');
	});

	it('does not cut what just fits', async () => {
		const { run, lines } = setup({ baseMap: { text: 'a'.repeat(3700) } });
		expect(await run('get?path=baseMap.text')).not.toHaveProperty('isCut');
		expect(utf8Length(lines[0]!)).toBeLessThanOrEqual(MAX_LINE_BYTES);
	});
});

describe('wait', () => {
	it('answers when two checks in a row find the app ready', async () => {
		const { run } = setup();
		expect(await run('wait?n=1')).toEqual({ n: 1, command: 'wait', ok: true, waitedMs: 600 });
	});

	it('waits for the tasks, and starts again when one begins', async () => {
		const { run, store, wait } = setup();
		store.dispatch(addBusyKey('a'));
		let checks = 0;
		wait.mockImplementation(async () => {
			checks++;
			// Done after the third check, busy again at the fourth.
			if (3 === checks || 6 === checks) {
				store.dispatch(removeBusyKey('a'));
			}
			if (4 === checks) {
				store.dispatch(addBusyKey('a'));
			}
		});
		expect((await run('wait')).ok).toBe(true);
		expect(checks).toBe(7);
	});

	it('gives up after the time limit, with what is missing', async () => {
		const { run, store, setMoving } = setup();
		store.dispatch(addBusyKey('lines:load'));
		setMoving(true);
		expect(await run('wait?n=1&timeout=900')).toEqual({
			n: 1,
			command: 'wait',
			ok: false,
			error: 'not ready in time',
			busy: ['lines:load'],
			isStill: false,
			isFetching: false,
		});
	});

	it('waits 20 seconds if nothing else is said', async () => {
		const { run, store, wait } = setup();
		store.dispatch(addBusyKey('a'));
		expect((await run('wait')).ok).toBe(false);
		expect(wait.mock.calls.reduce((sum, [ms]) => sum + ms, 0)).toBeGreaterThanOrEqual(20000);
		expect(wait.mock.calls.reduce((sum, [ms]) => sum + ms, 0)).toBeLessThan(20600);
	});

	it('gives up without a map', async () => {
		const { run, getMap } = setup();
		getMap.mockReturnValue(null);
		expect(await run('wait?timeout=600')).toMatchObject({ ok: false, isStill: false });
	});

	it('waits for the queries of the database', async () => {
		const { run, getIsFetching } = setup();
		getIsFetching.mockReturnValueOnce(true).mockReturnValueOnce(true);
		expect(await run('wait')).toMatchObject({ ok: true, waitedMs: 1200 });

		getIsFetching.mockReturnValue(true);
		expect(await run('wait?timeout=900')).toMatchObject({
			ok: false,
			isStill: true,
			isFetching: true,
		});
	});

	it('answers in time also when the map never does', async () => {
		const { handle, answers, map, timers } = setup();
		map.getPosition.mockReturnValue(new Promise<never>(() => {}));
		const done = handle('straymaptest://wait?n=1');
		expect(answers).toEqual([]);
		timers.forEach((runOut) => runOut());
		await done;
		expect(answers).toEqual([expect.objectContaining({ n: 1, ok: false, isStill: false })]);
	});

	it('ends both of two waits at once', async () => {
		const { handle, answers, timers } = setup();
		await Promise.all([
			handle('straymaptest://wait?n=1'),
			handle('straymaptest://wait?n=2'),
		]);
		expect(answers.map(({ n, ok }) => [n, ok]).sort()).toEqual([
			[1, true],
			[2, true],
		]);
		// No timer is left over.
		expect(timers.size).toBe(0);
	});

	it('takes a time limit of 10 minutes at most', async () => {
		const { run } = setup();
		expect((await run('wait?timeout=600000')).ok).toBe(true);
		expect(await run('wait?timeout=600001')).toMatchObject({
			ok: false,
			error: expect.stringContaining('600000'),
		});
	});

	it.each([
		'timeout=0',
		'timeout=-1',
		'timeout=soon',
		'timeout=',
		'timeout=Infinity',
	])('refuses "%s"', async (query) => {
		const { run, wait } = setup();
		expect((await run(`wait?${query}`)).ok).toBe(false);
		expect(wait).not.toHaveBeenCalled();
	});
});

describe('state with a map which never answers', () => {
	it('answers with an error', async () => {
		const { handle, answers, map, timers } = setup();
		map.getPosition.mockReturnValue(new Promise<never>(() => {}));
		const done = handle('straymaptest://state?n=1');
		expect(answers).toEqual([]);
		timers.forEach((runOut) => runOut());
		await done;
		expect(answers).toEqual([
			{ n: 1, command: 'state', ok: false, error: 'the map does not answer' },
		]);
	});
});

describe('state without a map', () => {
	it('answers all but the position', async () => {
		const { run, getMap } = setup();
		getMap.mockReturnValue(null);
		const answer = await run('state');
		expect(answer).toMatchObject({ ok: true, isFlying: false, ui: { pages: [] } });
		expect(answer).not.toHaveProperty('center');
		expect(answer).not.toHaveProperty('isStill');
	});
});

describe('open and close', () => {
	it('opens a page as the only one, and closes all, which saves no drawer', async () => {
		const { run, store } = setup();
		store.dispatch(setUiItemKeys(['settings', 'downloads']));

		const opened = await run('open?n=1&page=maps');
		expect(opened).toMatchObject({
			ok: true,
			before: { pages: ['settings', 'downloads'] },
			ui: { pages: ['maps'] },
		});

		const closed = await run('close');
		expect(closed).toMatchObject({
			ok: true,
			before: { pages: ['maps'] },
			ui: { pages: [] },
		});
		expect(savedKeys()).toEqual([]);
	});

	it('opens a drawer panel, closing the pages first, and of the drawers saves its selection', async () => {
		const { run, store, drawers } = setup();
		store.dispatch(setUiItemKeys(['settings']));

		const answer = await run('open?drawer=routing');

		expect(answer).toMatchObject({
			ok: true,
			before: { pages: ['settings'], drawers: { right: { isOpen: false } } },
			ui: { pages: [], drawers: { right: { selected: 'routing', isOpen: true } } },
		});
		expect(drawers.right.expand).toHaveBeenCalledWith(true);
		expect(drawers.left.expand).not.toHaveBeenCalled();
		expect(savedKeys()).toEqual(['drawersSettings']);
		expect(JSON.parse((DefaultPreference.set as jest.Mock).mock.calls[0][1])).toEqual({
			selectedKeyRight: 'routing',
		});
	});

	it('opens a tab of the bottom drawer, and of the drawers saves only that', async () => {
		const { run, drawers } = setup();
		const answer = await run('open?bottom=chart%3Aline%3A1');
		expect(answer).toMatchObject({
			ok: true,
			ui: { drawers: { bottom: { selected: 'chart:line:1', isOpen: true } } },
		});
		expect(drawers.bottom.expand).toHaveBeenCalledWith(true);
		expect(savedKeys()).toEqual(['bottomDrawerSettings']);
	});

	it.each([
		'left',
		'right',
		'bottom',
	] as DrawerHandleSide[])('closes the drawer %s without saving a drawer', async (side) => {
		const { run, drawers } = setup();
		await run('open?drawer=lines');
		jest.clearAllMocks();

		const answer = await run(`close?drawer=${side}`);

		expect(answer.ok).toBe(true);
		expect(answer.ui.drawers[side].isOpen).toBe(false);
		expect(drawers[side].expand).toHaveBeenCalledWith(false);
		expect(savedKeys()).toEqual([]);
	});

	it.each([
		['page=nowhere', 'one of settings, maps, downloads, linesBrowser'],
		['page=constructor', 'unknown page'],
		['page=chartFullscreen', "commands don't open"],
		['page=import', "commands don't open"],
		['page=brandNew', 'not checked yet'],
		['drawer=nothing', 'one of lines, maps, routing'],
		['drawer=follow', 'on no side'],
		['drawer=settingsHandle', 'not a panel'],
		['bottom=nothing', 'one of chart:line:1'],
		['', 'one of page, drawer, bottom'],
		['page=maps&drawer=lines', 'one of page, drawer, bottom'],
		['window=maps', 'one of page, drawer, bottom'],
	])('does not open "%s"', async (query, error) => {
		const { run, store, drawers } = setup();
		const before = store.getState();
		const answer = await run(`open?${query}`);
		expect(answer.ok).toBe(false);
		expect(answer.error).toContain(error);
		expect(store.getState()).toBe(before);
		Object.values(drawers).forEach((drawer) => expect(drawer.expand).not.toHaveBeenCalled());
	});

	it.each([
		'drawer=middle',
		'drawer=',
		'page=maps',
		'drawer=left&page=maps',
	])('does not close "%s"', async (query) => {
		const { run, store } = setup();
		const before = store.getState();
		expect((await run(`close?${query}`)).ok).toBe(false);
		expect(store.getState()).toBe(before);
	});

	it.each([
		'close',
		'open?page=settings',
		'open?drawer=lines',
		'open?bottom=chart%3Aline%3A1',
	])('does not leave the import page for "%s"', async (command) => {
		const { run, store } = setup();
		store.dispatch(setUiItemKeys(['linesBrowser', 'import']));
		expect(await run(command)).toMatchObject({ ok: false });
		expect(store.getState().ui.uiItemKeys).toEqual(['linesBrowser', 'import']);
	});

	it.each([
		'layersTemp',
		'layerTemp',
		'mapsforgeProfilesTemp',
		'mapsforgeProfileTemp',
	])('neither opens nor closes anything with unsaved %s', async (key) => {
		const { run, store, drawers } = setup({ baseMap: { [key]: [] } });
		// Also without the page: the drawer panel has the same dialogs.
		for (const command of [
			'open?page=settings',
			'open?page=maps',
			'open?drawer=lines',
			'open?bottom=chart%3Aline%3A1',
			'close',
			'close?drawer=right',
		]) {
			expect(await run(command)).toMatchObject({
				ok: false,
				error: expect.stringContaining('unsaved changes'),
			});
		}
		expect(store.getState().ui.uiItemKeys).toEqual([]);
		Object.values(drawers).forEach((drawer) => expect(drawer.expand).not.toHaveBeenCalled());
	});

	it('does not leave a page which was not checked', async () => {
		const { run, store } = setup();
		store.dispatch(setUiItemKeys(['brandNew']));
		expect(await run('close')).toMatchObject({
			ok: false,
			error: expect.stringContaining('not checked yet'),
		});
		expect(store.getState().ui.uiItemKeys).toEqual(['brandNew']);
	});

	it('leaves the fullscreen chart, which it does not open', async () => {
		const { run, store } = setup();
		store.dispatch(setUiItemKeys(['chartFullscreen']));
		expect(await run('close')).toMatchObject({ ok: true, ui: { pages: [] } });
	});

	it('neither opens nor closes anything while a dialog is open', async () => {
		const { run, store, drawers } = setup();
		const closeDialog = registerOpenDialog();
		const before = store.getState();
		for (const command of [
			'open?page=settings',
			'open?drawer=lines',
			'open?bottom=chart%3Aline%3A1',
			'close',
			'close?drawer=right',
		]) {
			expect(await run(command)).toMatchObject({
				ok: false,
				error: expect.stringContaining('a dialog is open'),
			});
		}
		expect(store.getState()).toBe(before);
		Object.values(drawers).forEach((drawer) => expect(drawer.expand).not.toHaveBeenCalled());
		expect((await run('state')).ui.isDialogOpen).toBe(true);

		closeDialog();
		expect(await run('open?page=settings')).toMatchObject({
			ok: true,
			ui: { isDialogOpen: false },
		});
	});

	it('says when a drawer does not move, and what has changed by then', async () => {
		const { run, store, drawers } = setup();
		store.dispatch(setUiItemKeys(['settings']));
		drawers.right.expand.mockImplementation(() => {});
		expect(await run('open?drawer=routing')).toMatchObject({
			ok: false,
			error: 'the drawer right did not open',
			before: { pages: ['settings'], drawers: { right: { selected: 'maps' } } },
			ui: { pages: [], drawers: { right: { selected: 'routing', isOpen: false } } },
		});
	});

	it('answers without before and ui when nothing was tried', async () => {
		const { run } = setup();
		const answer = await run('open?drawer=nothing');
		expect(answer).not.toHaveProperty('before');
		expect(answer).not.toHaveProperty('ui');
	});

	it('says when the drawers are not there, and changes nothing', async () => {
		const { run, store } = setup();
		cleanup();
		const before = store.getState();
		expect((await run('open?drawer=routing')).ok).toBe(false);
		expect((await run('open?bottom=chart%3Aline%3A1')).ok).toBe(false);
		expect((await run('close?drawer=left')).ok).toBe(false);
		expect(store.getState()).toBe(before);
	});
});

describe('drawer handles', () => {
	it('keeps those of a new mount when the old one is cleaned up', () => {
		const first = { left: createDrawer(), right: createDrawer() };
		const second = { left: createDrawer(), right: createDrawer() };
		const cleanupFirst = registerDrawerHandles(first);
		const cleanupSecond = registerDrawerHandles(second);

		cleanupFirst();
		expect(getDrawerHandle('left')).toBe(second.left);
		expect(getDrawerHandle('right')).toBe(second.right);

		cleanupSecond();
		expect(getDrawerHandle('left')).toBeNull();
		expect(getDrawerHandle('right')).toBeNull();
	});

	it('leaves the other drawers alone', () => {
		const side = createDrawer();
		const bottom = createDrawer();
		const cleanupSide = registerDrawerHandles({ left: side });
		const cleanupBottom = registerDrawerHandles({ bottom });
		cleanupBottom();
		expect(getDrawerHandle('left')).toBe(side);
		cleanupSide();
	});
});
