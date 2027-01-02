/**
 * Stopping route planning: keep, remove from map, delete. The database is
 * replaced by two in-memory tables, the Redux slices and thunks are real.
 */

/**
 * External dependencies
 */
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient } from '@tanstack/react-query';

/**
 * Internal dependencies
 */
import routingReducer, { processRouting, setIsRoutingAction, setRoutingLineId } from '../slice';
import { stopRouting } from '../stopRouting';
import { getCoordsFromRouting } from '../utils';
import linesReducer, { setLinesSelected, setChartLines } from '../../lines/slice';
import chartReducer from '../../chart/slice';
import lineFollowReducer from '../../lineFollow/slice';
import trackRecordingReducer, {
	setLastRecordedLineId,
	setPausedLineId,
} from '../../trackRecording/slice';
import { createLines } from '../../lines/db/actionsLine';
import { dbConnection } from '../../dbLoader/DBConnection';

const mockDb = {
	routes: new Map<number, any>(),
	points: new Map<number, any[]>(),
	lines: new Set<number>(),
	nextLineId: 100,
};

jest.mock('../db/fetch', () => ({
	fetchRoutes: jest.fn(async ({ routeId }: { routeId: number }) => {
		const route = mockDb.routes.get(routeId);
		return route ? [{ ...route, points: mockDb.points.get(routeId) ?? [] }] : [];
	}),
}));

jest.mock('../db/actionsRoute', () => ({
	deleteRouteAndLine: jest.fn(async (id: number, lineId?: number) => {
		mockDb.routes.delete(id);
		mockDb.points.delete(id);
		lineId && mockDb.lines.delete(lineId);
	}),
	updateRoute: jest.fn(async (id: number, data: object) => {
		const route = mockDb.routes.get(id);
		route && mockDb.routes.set(id, { ...route, ...data });
	}),
}));

jest.mock('../../lines/db/actionsLine', () => ({
	createLines: jest.fn(),
	updateLine: jest.fn(),
	lineAddTag: jest.fn(),
	deleteLine: jest.fn(async (id: number) => {
		mockDb.lines.delete(id);
	}),
	deleteLines: jest.fn(async (ids: number[]) => {
		ids.forEach((id) => mockDb.lines.delete(id));
	}),
}));

jest.mock('../../lines/db/actionsTag', () => ({
	ensureTagByLabel: jest.fn().mockResolvedValue(1),
}));

const insertLine = async () => {
	const id = mockDb.nextLineId++;
	mockDb.lines.add(id);
	return [{ id }];
};

const ROUTE_ID = 7;
const LINE_ID = 3;

const point = (id: number) => ({
	id,
	geometry: {
		type: 'Point',
		coordinates: [
			id,
			id,
			0,
		],
	},
});

const addRoute = (lineId: number | null, pointCount = 2) => {
	mockDb.routes.set(ROUTE_ID, {
		id: ROUTE_ID,
		line_id: lineId,
		point_order: [],
		profile: { provider: 'brouter' },
	});
	mockDb.points.set(
		ROUTE_ID,
		Array.from({ length: pointCount }, (_, i) => point(i + 1))
	);
	lineId && mockDb.lines.add(lineId);
};

const createStore = () => {
	const store = configureStore({
		reducer: {
			routing: routingReducer,
			lines: linesReducer,
			chart: chartReducer,
			lineFollow: lineFollowReducer,
			trackRecording: trackRecordingReducer,
		},
		middleware: (getDefault) => getDefault({ serializableCheck: false, immutableCheck: false }),
	});
	return store;
};
type Store = ReturnType<typeof createStore>;

const startRouting = (store: Store, lineId: number | null) => {
	store.dispatch(setIsRoutingAction(ROUTE_ID));
	if (lineId) {
		store.dispatch(setRoutingLineId(lineId));
		run(store, setLinesSelected([lineId, 55]));
	}
};

const flush = () => new Promise((resolve) => setImmediate(resolve));

const run = (store: Store, thunk: any): Promise<void> =>
	(store.dispatch as (action: any) => any)(thunk) as Promise<void>;

let queryClient: QueryClient;

beforeEach(() => {
	mockDb.routes.clear();
	mockDb.points.clear();
	mockDb.lines.clear();
	mockDb.nextLineId = 100;
	(createLines as jest.Mock).mockImplementation(insertLine);
	(getCoordsFromRouting as jest.Mock).mockResolvedValue([
		[
			1,
			1,
			0,
		],
		[
			2,
			2,
			0,
		],
	]);
	queryClient = new QueryClient({
		defaultOptions: { queries: { staleTime: Infinity, gcTime: 0, retry: false } },
	});
	dbConnection.queryClient = queryClient;
});

afterEach(async () => {
	await flush();
	queryClient.clear();
});

describe('stopRouting', () => {
	it('keep: stops and keeps route and line on the map', async () => {
		addRoute(LINE_ID);
		const store = createStore();
		startRouting(store, LINE_ID);

		await run(store, stopRouting('keep'));
		await flush();

		expect(store.getState().routing.isRouting).toBe(false);
		expect(mockDb.routes.has(ROUTE_ID)).toBe(true);
		expect(mockDb.lines.has(LINE_ID)).toBe(true);
		expect(store.getState().lines.selected).toEqual([LINE_ID, 55]);
	});

	it('removeFromMap: stops, keeps route and line, deselects the line', async () => {
		addRoute(LINE_ID);
		const store = createStore();
		startRouting(store, LINE_ID);

		await run(store, stopRouting('removeFromMap'));
		await flush();

		expect(store.getState().routing.isRouting).toBe(false);
		expect(mockDb.routes.has(ROUTE_ID)).toBe(true);
		expect(mockDb.lines.has(LINE_ID)).toBe(true);
		expect(store.getState().lines.selected).toEqual([55]);
	});

	it('removeFromMap: works before the line id reached the store', async () => {
		addRoute(LINE_ID);
		const store = createStore();
		store.dispatch(setIsRoutingAction(ROUTE_ID));
		run(store, setLinesSelected([LINE_ID]));

		await run(store, stopRouting('removeFromMap'));

		expect(store.getState().lines.selected).toEqual([]);
	});

	it('delete: removes waypoints, route and line, and what refers to the line', async () => {
		addRoute(LINE_ID);
		const store = createStore();
		startRouting(store, LINE_ID);
		store.dispatch(setChartLines([LINE_ID]));
		store.dispatch(setPausedLineId(LINE_ID));
		store.dispatch(setLastRecordedLineId(LINE_ID));
		const invalidate = jest.spyOn(queryClient, 'invalidateQueries');

		await run(store, stopRouting('delete'));
		await flush();

		const state = store.getState();
		expect(state.routing.isRouting).toBe(false);
		expect(mockDb.routes.size).toBe(0);
		expect(mockDb.points.size).toBe(0);
		expect(mockDb.lines.size).toBe(0);
		expect(state.lines.selected).toEqual([55]);
		expect(state.lines.chartLines).toEqual([]);
		expect(state.trackRecording.pausedLineId).toBeNull();
		expect(state.trackRecording.lastRecordedLineId).toBeNull();
		expect(invalidate).toHaveBeenCalledWith({ queryKey: ['route', ROUTE_ID] });
		expect(invalidate).toHaveBeenCalledWith({ queryKey: ['routeForLine', LINE_ID] });
	});

	const setSpots = (spots: number[]) =>
		mockDb.points.set(
			ROUTE_ID,
			spots.map((spot, i) => ({ ...point(spot), id: i + 1 }))
		);

	it.each(['keep', 'removeFromMap'] as const)(
		'%s: keeps the line when only the first two waypoints are at the same spot',
		async (choice) => {
			addRoute(LINE_ID);
			setSpots([
				1,
				1,
				2,
			]);
			const store = createStore();
			startRouting(store, LINE_ID);

			await run(store, stopRouting(choice));
			await flush();

			expect(mockDb.lines.has(LINE_ID)).toBe(true);
		}
	);

	it.each([
		[[1]],
		[[1, 1]],
		[
			[
				1,
				1,
				1,
			],
		],
	])('keep: deletes the line which leads nowhere, with waypoints at %j', async (spots) => {
		addRoute(LINE_ID);
		setSpots(spots);
		const store = createStore();
		startRouting(store, LINE_ID);

		await run(store, stopRouting('keep'));
		await flush();

		expect(mockDb.lines.has(LINE_ID)).toBe(false);
	});

	it('does nothing when another route got active in the meantime', async () => {
		addRoute(LINE_ID);
		const store = createStore();
		startRouting(store, LINE_ID);

		await run(store, stopRouting('delete', ROUTE_ID + 1));

		expect(store.getState().routing.isRouting).toBe(ROUTE_ID);
		expect(mockDb.routes.size).toBe(1);
		expect(mockDb.lines.size).toBe(1);
	});

	it('does nothing when not routing', async () => {
		addRoute(LINE_ID);
		const store = createStore();

		await run(store, stopRouting('delete'));

		expect(mockDb.routes.size).toBe(1);
		expect(mockDb.lines.size).toBe(1);
	});
});

describe('delete while a calculation runs', () => {
	it('creates no orphaned line when BRouter answers afterwards', async () => {
		addRoute(null);
		const store = createStore();
		startRouting(store, null);

		let answer: (coords: number[][]) => void = () => {};
		(getCoordsFromRouting as jest.Mock).mockImplementation(
			() => new Promise((resolve) => (answer = resolve))
		);
		const processing = run(store, processRouting(queryClient));
		await flush();

		await run(store, stopRouting('delete'));
		answer([
			[
				1,
				1,
				0,
			],
			[
				2,
				2,
				0,
			],
		]);
		await processing;
		await flush();

		expect(createLines).not.toHaveBeenCalled();
		expect(mockDb.lines.size).toBe(0);
		expect(mockDb.routes.size).toBe(0);
	});

	it('also deletes a line which is being created at that moment', async () => {
		addRoute(null);
		const store = createStore();
		startRouting(store, null);

		let finishInsert: () => void = () => {};
		(createLines as jest.Mock).mockImplementation(async () => {
			await new Promise<void>((resolve) => (finishInsert = resolve));
			return insertLine();
		});
		const processing = run(store, processRouting(queryClient));
		await flush();
		expect(createLines).toHaveBeenCalled();

		const stopping = run(store, stopRouting('delete'));
		await flush();
		finishInsert();
		await Promise.all([processing, stopping]);
		await flush();

		expect(mockDb.lines.size).toBe(0);
		expect(mockDb.routes.size).toBe(0);
		expect(store.getState().lines.selected).toEqual([]);
	});

	it.each([
		['keep', true],
		['removeFromMap', false],
	] as const)('%s: the first line is on the map afterwards: %s', async (choice, isOnMap) => {
		addRoute(null);
		const store = createStore();
		startRouting(store, null);

		let answer: (coords: number[][]) => void = () => {};
		(getCoordsFromRouting as jest.Mock).mockImplementation(
			() => new Promise((resolve) => (answer = resolve))
		);
		const processing = run(store, processRouting(queryClient));
		await flush();

		await run(store, stopRouting(choice));
		answer([
			[
				1,
				1,
				0,
			],
			[
				2,
				2,
				0,
			],
		]);
		await processing;
		await flush();

		expect(mockDb.lines.size).toBe(1);
		expect(store.getState().lines.selected).toEqual(isOnMap ? [100] : []);
	});
});
