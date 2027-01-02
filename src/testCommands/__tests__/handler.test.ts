/**
 * The commands against a map which only records what it is told. The store
 * slices are real.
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
import view3dReducer, {
	setHeightMultiplier,
	setInitialized,
	setIsTerrainEnabled,
} from '../../features/view3d/slice';
import {
	selectIsGlobeShown,
	selectIsRotationEnabled,
	selectIsTerrainShown,
	selectIsTiltEnabled,
} from '../../features/view3d/selectors';
import { saveToStorage } from '../../features/view3d/connectStorage';
import gnssReducer, { setIsCenterActive } from '../../features/gnss/slice';
import uiReducer from '../../features/ui/slice';
import drawersReducer from '../../features/drawers/slice';
import bottomDrawerReducer from '../../features/bottomDrawer/slice';

const createStore = () =>
	configureStore({
		reducer: {
			view3d: view3dReducer,
			baseMap: (state: { hgtDirPath?: string } = { hgtDirPath: '/dem' }) => state,
			gnss: gnssReducer,
			ui: uiReducer,
			drawers: drawersReducer,
			bottomDrawer: bottomDrawerReducer,
		},
	});

const setup = () => {
	const store = createStore();
	const answers: any[] = [];
	let position = { center: [1, 2], zoomLevel: 10, bearing: 0, tilt: 0, roll: 0 };
	let isMoving = false;
	const map = {
		jumpTo: jest.fn(async (target: object) => {
			position = { ...position, ...target };
		}),
		getPosition: jest.fn(async () => {
			isMoving && (position = { ...position, zoomLevel: position.zoomLevel + 1 });
			return position;
		}),
	};
	let frames: ((now: number) => void)[] = [];
	const getMap = jest.fn((): typeof map | null => map);
	const handle = createCommandHandler({
		getMap,
		store: store as any,
		log: (line) => {
			expect(line.startsWith(LOG_PREFIX)).toBe(true);
			answers.push(JSON.parse(line.slice(LOG_PREFIX.length)));
		},
		requestFrame: (callback) => frames.push(callback),
		wait: async () => {},
		now: () => 0,
		getIsFetching: () => false,
		setTimer: () => () => {},
		getDrawer: () => null,
		getIsDialogOpen: () => false,
		getPageKeys: () => [],
		getPanelKeys: () => [],
		getTabKeys: () => [],
	});
	/** Runs one frame at the given time in ms. */
	const frame = async (now: number) => {
		const due = frames;
		frames = [];
		due.forEach((callback) => callback(now));
		await new Promise((resolve) => setImmediate(resolve));
	};
	return {
		store,
		answers,
		map,
		getMap,
		handle,
		frame,
		move: () => (isMoving = true),
		pendingFrames: () => frames.length,
	};
};

const keys = encodeURIComponent(
	JSON.stringify([
		{ t: 0, center: [0, 0], zoom: 4, heading: 0, tilt: 0 },
		{ t: 1, center: [1, 1], zoom: 6, heading: 90, tilt: 30 },
	])
);

beforeEach(() => jest.clearAllMocks());

describe('test commands', () => {
	it('answers with the number of the command, or counts itself', async () => {
		const { handle, answers } = setup();
		await handle('straymaptest://state?n=12');
		await handle('straymaptest://state');
		await handle('straymaptest://state');
		expect(answers.map((a) => a.n)).toEqual([
			12,
			1,
			2,
		]);
	});

	it('ignores other links', async () => {
		const { handle, answers } = setup();
		await handle('geo:1,2');
		await handle(null);
		expect(answers).toEqual([]);
	});

	it('answers unknown commands and broken links with an error', async () => {
		const { handle, answers } = setup();
		await handle('straymaptest://delete?n=1');
		await handle('straymaptest://jump?n=2&lng=%E0%A4');
		expect(answers.map((a) => [a.ok, !!a.error])).toEqual([
			[false, true],
			[false, true],
		]);
	});

	it('jumps to a position', async () => {
		const { handle, answers, map } = setup();
		await handle('straymaptest://jump?n=1&lng=11&lat=46&zoom=12&bearing=-20&tilt=30');
		expect(map.jumpTo).toHaveBeenCalledWith({
			center: [11, 46],
			zoomLevel: 12,
			bearing: -20,
			tilt: 30,
		});
		expect(answers).toEqual([{ n: 1, command: 'jump', ok: true }]);
	});

	it.each([
		'',
		'lng=1',
		'zoom=far',
		'lng=1&lat=95',
		'zoom=',
	])('refuses to jump with "%s"', async (query) => {
		const { handle, answers, map } = setup();
		await handle(`straymaptest://jump?${query}`);
		expect(map.jumpTo).not.toHaveBeenCalled();
		expect(answers[0].ok).toBe(false);
	});

	it('says when the map is not there', async () => {
		const { handle, answers, getMap } = setup();
		getMap.mockReturnValue(null);
		await handle('straymaptest://jump?zoom=3');
		expect(answers[0]).toMatchObject({ ok: false, error: 'the map is not there yet' });
	});

	it('plays a flight and reports frames and the longest gap', async () => {
		const { handle, answers, map, frame, pendingFrames } = setup();
		await handle(`straymaptest://flight?n=5&keys=${keys}`);
		expect(answers).toEqual([
			{ n: 5, command: 'flight', ok: true, event: 'started', seconds: 1 },
		]);

		for (const now of [
			1000,
			1016,
			1096,
			1500,
			2100,
		]) {
			await frame(now);
		}

		expect(pendingFrames()).toBe(0);
		expect(map.jumpTo).toHaveBeenCalledTimes(5);
		expect(map.jumpTo).toHaveBeenLastCalledWith(
			expect.objectContaining({ zoomLevel: 6, tilt: 30, bearing: -90 })
		);
		expect(answers[1]).toEqual({
			n: 5,
			command: 'flight',
			ok: true,
			event: 'ended',
			frames: 5,
			longestGapMs: 600,
			durationMs: 1100,
			isStopped: false,
		});
	});

	it('plays a built-in flight by its name, faster if asked', async () => {
		const { handle, answers } = setup();
		await handle('straymaptest://flight?name=moreno&speed=2');
		expect(answers[0]).toMatchObject({ ok: true, seconds: 10 });
	});

	it.each([
		'name=nowhere',
		'',
		`keys=${encodeURIComponent('[')}`,
		'name=moreno&speed=0',
	])('refuses the flight "%s"', async (query) => {
		const { handle, answers, pendingFrames } = setup();
		await handle(`straymaptest://flight?${query}`);
		expect(answers[0].ok).toBe(false);
		expect(pendingFrames()).toBe(0);
	});

	it.each([
		'stop',
		'jump?zoom=3',
		`flight?keys=${keys}`,
	])('%s ends a running flight', async (command) => {
		const { handle, answers, frame } = setup();
		await handle(`straymaptest://flight?n=1&keys=${keys}`);
		await frame(1000);

		await handle(`straymaptest://${command}${command.includes('?') ? '&' : '?'}n=2`);

		expect(answers.filter((a) => a.n === 1 && a.event === 'ended')).toEqual([
			expect.objectContaining({ frames: 1, isStopped: true }),
		]);
	});

	it('ends a flight when the map refuses to move', async () => {
		const { handle, answers, map, frame, pendingFrames } = setup();
		map.jumpTo.mockRejectedValue(new Error('gone'));
		await handle(`straymaptest://flight?n=1&keys=${keys}`);
		await frame(1000);
		await frame(1016);
		expect(pendingFrames()).toBe(0);
		expect(answers[1]).toMatchObject({ ok: false, event: 'ended', error: 'gone' });
	});

	it('reports a failure of the last frame', async () => {
		const { handle, answers, map, frame } = setup();
		await handle(`straymaptest://flight?n=1&keys=${keys}`);
		await frame(1000);
		map.jumpTo.mockRejectedValue(new Error('gone'));
		await frame(3000);
		expect(answers.slice(1)).toEqual([
			expect.objectContaining({ ok: false, event: 'ended', error: 'gone', frames: 2 }),
		]);
	});

	it('lets the user change a switch which a command has set', async () => {
		const { handle, store } = setup();
		await handle('straymaptest://set?terrain=off&tilt=off');
		store.dispatch(setIsTerrainEnabled(true));
		const state = store.getState() as any;
		expect(selectIsTerrainShown(state)).toBe(true);
		expect(selectIsTiltEnabled(state)).toBe(false);
	});

	describe('center mode', () => {
		const setupCentered = () => {
			const context = setup();
			context.store.dispatch(setIsCenterActive(true));
			const gnss = () => (context.store.getState() as any).gnss;
			return { ...context, gnss };
		};

		it('is paused during a flight, and not switched off', async () => {
			const { handle, frame, gnss } = setupCentered();
			await handle(`straymaptest://flight?keys=${keys}`);
			await frame(1000);
			expect(gnss()).toMatchObject({ isCenterPaused: true, isCenterActive: true });

			await frame(3000);

			expect(gnss()).toMatchObject({ isCenterPaused: false, isCenterActive: true });
			expect(DefaultPreference.set).not.toHaveBeenCalled();
		});

		it.each(['stop', 'jump?zoom=3'])('runs again after %s', async (command) => {
			const { handle, gnss } = setupCentered();
			await handle(`straymaptest://flight?keys=${keys}`);
			await handle(`straymaptest://${command}`);
			expect(gnss().isCenterPaused).toBe(false);
		});

		it('runs again when a flight fails', async () => {
			const { handle, map, frame, gnss } = setupCentered();
			map.jumpTo.mockRejectedValue(new Error('gone'));
			await handle(`straymaptest://flight?keys=${keys}`);
			await frame(1000);
			expect(gnss().isCenterPaused).toBe(false);
		});

		it('stays paused when a new flight replaces the running one', async () => {
			const { handle, gnss } = setupCentered();
			await handle(`straymaptest://flight?keys=${keys}`);
			await handle(`straymaptest://flight?keys=${keys}`);
			expect(gnss().isCenterPaused).toBe(true);
		});

		it('is not paused by a flight which is refused', async () => {
			const { handle, gnss } = setupCentered();
			await handle('straymaptest://flight?name=nowhere');
			expect(gnss().isCenterPaused).toBe(false);
		});

		it('keeps what the user chose during a flight', async () => {
			const { handle, frame, store, gnss } = setupCentered();
			await handle(`straymaptest://flight?keys=${keys}`);
			await frame(1000);
			store.dispatch(setIsCenterActive(false));
			await frame(3000);
			expect(gnss()).toMatchObject({ isCenterPaused: false, isCenterActive: false });
		});
	});

	it('reports the state', async () => {
		const { handle, answers } = setup();
		await handle('straymaptest://state?n=1');
		expect(answers[0]).toEqual({
			n: 1,
			command: 'state',
			ok: true,
			center: [1, 2],
			zoom: 10,
			bearing: 0,
			tilt: 0,
			isFlying: false,
			isStill: true,
			view3d: {
				terrain: true,
				globe: true,
				tilt: true,
				rotation: true,
				isSuspended: false,
			},
			ui: {
				pages: [],
				drawers: {
					left: { selected: 'lines', isOpen: false },
					right: { selected: 'maps', isOpen: false },
					bottom: { selected: null, isOpen: false },
				},
				busy: [],
				isDialogOpen: false,
			},
		});
	});

	it('reports a moving map', async () => {
		const { handle, answers, move } = setup();
		move();
		await handle('straymaptest://state');
		expect(answers[0].isStill).toBe(false);
	});

	it('switches for the session, without saving', async () => {
		const { handle, answers, store } = setup();
		store.dispatch(setInitialized(true));

		await handle('straymaptest://set?terrain=off&globe=off&tilt=off&rotation=off');

		const state = store.getState() as any;
		expect(selectIsTerrainShown(state)).toBe(false);
		expect(selectIsGlobeShown(state)).toBe(false);
		expect(selectIsTiltEnabled(state)).toBe(false);
		expect(selectIsRotationEnabled(state)).toBe(false);
		expect(answers[0]).toMatchObject({
			ok: true,
			view3d: { terrain: false, globe: false, tilt: false, rotation: false },
		});
		expect(DefaultPreference.set).not.toHaveBeenCalled();

		// A change by the user doesn't take the switches into the settings.
		store.dispatch(setHeightMultiplier(2));
		await saveToStorage(store.getState().view3d);
		expect(DefaultPreference.set).toHaveBeenCalledWith(
			'view3dSettings',
			JSON.stringify({ heightMultiplier: 2 })
		);
	});

	it('goes back to the settings', async () => {
		const { handle, store } = setup();
		await handle('straymaptest://set?terrain=off&tilt=off');
		await handle('straymaptest://set?terrain=saved');
		const state = store.getState() as any;
		expect(selectIsTerrainShown(state)).toBe(true);
		expect(selectIsTiltEnabled(state)).toBe(false);
	});

	it.each([
		'',
		'terrain=maybe',
		'terrain=off&buildings=on',
	])('changes nothing for "%s"', async (query) => {
		const { handle, answers, store } = setup();
		const before = store.getState();
		await handle(`straymaptest://set?${query}`);
		expect(answers[0].ok).toBe(false);
		expect(store.getState()).toBe(before);
	});
});
