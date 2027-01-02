/**
 * Only a complete calculation replaces the stored line of a route.
 */

/**
 * External dependencies
 */
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient } from '@tanstack/react-query';

/**
 * Internal dependencies
 */
import routingReducer, { processRouting, setIsRoutingAction } from '../slice';
import linesReducer from '../../lines/slice';
import { getCoordsFromRouting } from '../utils';
import { createLines, updateLine } from '../../lines/db/actionsLine';
import { dbConnection } from '../../dbLoader/DBConnection';

const mockRoute: { points: any[]; line_id: number | null } = { points: [], line_id: 3 };

jest.mock('../db/fetch', () => ({
	fetchRoutes: jest.fn(async () => [
		{
			id: 7,
			line_id: mockRoute.line_id,
			point_order: [],
			profile: { provider: 'brouter' },
			points: mockRoute.points,
		},
	]),
}));
jest.mock('../db/actionsRoute', () => ({ updateRoute: jest.fn() }));
jest.mock('../../lines/db/actionsLine', () => ({
	createLines: jest.fn(async () => [{ id: 100 }]),
	updateLine: jest.fn(),
	lineAddTag: jest.fn(),
	deleteLine: jest.fn(),
}));
jest.mock('../../lines/db/actionsTag', () => ({
	ensureTagByLabel: jest.fn().mockResolvedValue(1),
}));

const points = (...spots: number[]) =>
	spots.map((spot, i) => ({
		id: i + 1,
		geometry: {
			type: 'Point',
			coordinates: [
				spot,
				spot,
				0,
			],
		},
	}));

const COORDS = [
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
];

const route = getCoordsFromRouting as jest.Mock;

const createStore = () => {
	const store = configureStore({
		reducer: { routing: routingReducer, lines: linesReducer },
		middleware: (getDefault) => getDefault({ serializableCheck: false, immutableCheck: false }),
	});
	store.dispatch(setIsRoutingAction(7));
	return store;
};
const calculate = (store: ReturnType<typeof createStore>) =>
	(store.dispatch as any)(processRouting(dbConnection.queryClient!)) as Promise<void>;

beforeEach(() => {
	jest.clearAllMocks();
	route.mockResolvedValue(COORDS);
	mockRoute.line_id = 3;
	dbConnection.queryClient = new QueryClient({
		defaultOptions: { queries: { staleTime: Infinity, gcTime: 0, retry: false } },
	});
});

afterEach(() => dbConnection.queryClient!.clear());

describe('the stored line', () => {
	it('is replaced when every segment was calculated', async () => {
		mockRoute.points = points(1, 2, 3);
		await calculate(createStore());
		expect(updateLine).toHaveBeenCalledTimes(1);
	});

	it.each([[[]], [[1]], [[1, 1]]])('stays with waypoints at %j', async (spots) => {
		mockRoute.points = points(...spots);
		const store = createStore();
		await calculate(store);
		expect(updateLine).not.toHaveBeenCalled();
		// Still the routing line, so the map doesn't draw it.
		expect(store.getState().routing.routingLineId).toBe(3);
	});

	it.each([1, 2])('stays when %i of 2 segments failed', async (failing) => {
		mockRoute.points = points(1, 2, 3);
		route.mockRejectedValueOnce('no data');
		failing === 2 && route.mockRejectedValueOnce('no data');
		await calculate(createStore());
		expect(updateLine).not.toHaveBeenCalled();
	});

	it('creates no line for a new route when a segment failed', async () => {
		mockRoute.line_id = null;
		mockRoute.points = points(1, 2, 3);
		route.mockRejectedValueOnce('no data');
		await calculate(createStore());
		expect(createLines).not.toHaveBeenCalled();
	});

	it('is replaced when only waypoints on the same spot have no segment', async () => {
		mockRoute.points = points(1, 2, 2, 3);
		await calculate(createStore());
		expect(updateLine).toHaveBeenCalledTimes(1);
	});

	it('calculates a failed segment again the next time', async () => {
		mockRoute.points = points(1, 2, 3);
		route.mockRejectedValueOnce('no data');
		const store = createStore();
		await calculate(store);
		await calculate(store);

		expect(route).toHaveBeenCalledTimes(3);
		expect(updateLine).toHaveBeenCalledTimes(1);
		expect(store.getState().routing.segments['1_2'].errorMsg).toBeUndefined();
	});
});
