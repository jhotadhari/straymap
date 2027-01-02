/**
 * Center mode while it is paused for a camera flight.
 */

/**
 * External dependencies
 */
import React from 'react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

/**
 * Internal dependencies
 */
import { useGnssCenterMode } from '../hooks/useGnssCenterMode';
import gnssReducer, { setGnssPosition, setIsCenterActive, setIsCenterPaused } from '../slice';
import { AppContext, MapContext } from '../../../Context';

const mockFlyTo = jest.fn().mockResolvedValue(undefined);
jest.mock('react-native-mapsforge-vtm', () => ({ useMap: () => ({ flyTo: mockFlyTo }) }));

let mockPoll: (event: { center: number[] }) => void;
jest.mock('../../dashboard/hooks/useMapEventInterval', () => ({
	useMapEventInterval: (callback: typeof mockPoll) => (mockPoll = callback),
}));
// The app's hooks import every feature.
jest.mock('../../../store/hooks', () => {
	const redux = require('react-redux');
	return { useAppSelector: redux.useSelector };
});

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const fix = (lng: number) => ({
	lng,
	lat: 0,
	altitude: null,
	bearing: 0,
	accuracy: 1,
	speed: 0,
	timestamp: lng * 1000,
});

const createStore = () =>
	configureStore({
		reducer: {
			gnss: gnssReducer,
			measure: (state = { position: null }) => state,
			routing: (state = { movedPointId: null }) => state,
			general: (
				state = {
					unitPrefs: { distance: { unit: 'km', round: 1 } },
					mapUpdateInterval: 40,
				}
			) => state,
		},
	});

let renderer: ReactTestRenderer;
let result: ReturnType<typeof useGnssCenterMode>;

const Probe = () => {
	result = useGnssCenterMode();
	return null;
};

const currentMapEventRef = { current: { center: [1, 0] } };

const setup = async () => {
	const store = createStore();
	store.dispatch(setGnssPosition(fix(1)));
	store.dispatch(setIsCenterActive(true));
	await act(async () => {
		renderer = create(
			<Provider store={store}>
				<AppContext.Provider value={{ mapViewNativeNodeHandle: 1 } as any}>
					<MapContext.Provider value={{ currentMapEventRef } as any}>
						<Probe />
					</MapContext.Provider>
				</AppContext.Provider>
			</Provider>
		);
	});
	mockFlyTo.mockClear();
	const dispatch = (action: any) =>
		act(async () => {
			store.dispatch(action);
		});
	/** The map is shown somewhere else, after the settle window. */
	const flyAway = async () => {
		currentMapEventRef.current = { center: [20, 20] };
		await act(async () => jest.advanceTimersByTime(1000));
		await act(async () => mockPoll(currentMapEventRef.current));
	};
	const wait = (seconds: number) => act(async () => jest.advanceTimersByTime(seconds * 1000));
	return { store, dispatch, flyAway, wait };
};

beforeEach(() => {
	jest.useFakeTimers();
	mockFlyTo.mockClear();
	currentMapEventRef.current = { center: [1, 0] };
});

afterEach(async () => {
	await act(async () => renderer.unmount());
	jest.useRealTimers();
});

describe('useGnssCenterMode while paused', () => {
	it('leaves the map alone and shows nothing', async () => {
		const { dispatch, flyAway, wait } = await setup();
		await dispatch(setIsCenterPaused(true));
		await flyAway();
		await dispatch(setGnssPosition(fix(2)));
		await wait(60);

		expect(mockFlyTo).not.toHaveBeenCalled();
		expect(result).toEqual({ mode: 'off', labelText: null });
	});

	it('goes back to the position after the usual delay, when the pause ends', async () => {
		const { dispatch, flyAway, wait } = await setup();
		await dispatch(setIsCenterPaused(true));
		await flyAway();
		// Longer than the delay: the countdown from before the end is over.
		await wait(60);
		await dispatch(setIsCenterPaused(false));
		expect(result.mode).toBe('pannedAway');

		await wait(9);
		expect(mockFlyTo).not.toHaveBeenCalled();
		await wait(2);
		expect(mockFlyTo).toHaveBeenCalledWith({ center: [1, 0] }, expect.anything());
	});

	it('waits for the delay, too, when a return was due before the pause', async () => {
		const { dispatch, flyAway, wait } = await setup();
		await flyAway();
		await dispatch(setGnssPosition(null));
		// Due now, but there is no fix.
		await wait(11);
		await dispatch(setIsCenterPaused(true));
		await dispatch(setIsCenterPaused(false));

		await dispatch(setGnssPosition(fix(2)));

		expect(mockFlyTo).not.toHaveBeenCalled();
		await wait(11);
		expect(mockFlyTo).toHaveBeenCalledTimes(1);
	});

	it('stays off when the user switched it off meanwhile', async () => {
		const { dispatch, flyAway, wait } = await setup();
		await dispatch(setIsCenterPaused(true));
		await flyAway();
		await dispatch(setIsCenterActive(false));
		await dispatch(setIsCenterPaused(false));
		await wait(60);

		expect(mockFlyTo).not.toHaveBeenCalled();
		expect(result.mode).toBe('off');
	});

	it('does not move when the user switches it on during the pause', async () => {
		const { dispatch } = await setup();
		await dispatch(setIsCenterActive(false));
		await dispatch(setIsCenterPaused(true));
		await dispatch(setIsCenterActive(true));
		expect(mockFlyTo).not.toHaveBeenCalled();
	});
});
