/**
 * Center mode: the return timer and the wait after a flight.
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
import gnssReducer, { setGnssPosition, setIsCenterActive } from '../slice';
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

type GeneralState = { unitPrefs: object; mapUpdateInterval: number };

const createStore = (mapUpdateInterval: number) =>
	configureStore({
		reducer: {
			gnss: gnssReducer,
			measure: (state = { position: null }) => state,
			routing: (state = { movedPointId: null }) => state,
			general: (
				state: GeneralState = {
					unitPrefs: { distance: { unit: 'km', round: 1 } },
					mapUpdateInterval,
				},
				action: { type: string; payload?: number }
			): GeneralState =>
				'interval' === action.type
					? { ...state, mapUpdateInterval: action.payload! }
					: state,
		},
	});

let renderer: ReactTestRenderer | null;
let result: ReturnType<typeof useGnssCenterMode>;

const Probe = () => {
	result = useGnssCenterMode();
	return null;
};

const currentMapEventRef = { current: { center: [1, 0] } };

const setup = async (mapUpdateInterval = 40) => {
	const store = createStore(mapUpdateInterval);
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
	const dispatch = (action: any) =>
		act(async () => {
			store.dispatch(action);
		});
	const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
	const poll = () => act(async () => mockPoll(currentMapEventRef.current));
	/** A new fix, while the map still reports the position before the flight. */
	const staleAfterFlight = async (ms: number) => {
		await wait(1000);
		await dispatch(setGnssPosition(fix(2)));
		await wait(ms);
		await poll();
		return result.mode;
	};
	return { dispatch, wait, poll, staleAfterFlight };
};

beforeEach(() => {
	jest.useFakeTimers();
	mockFlyTo.mockClear();
	currentMapEventRef.current = { center: [1, 0] };
});

afterEach(async () => {
	await act(async () => renderer?.unmount());
	renderer = null;
	jest.useRealTimers();
});

describe('useGnssCenterMode timers', () => {
	it('clears the return timer on unmount', async () => {
		const { wait, poll } = await setup();
		await wait(1000);
		currentMapEventRef.current = { center: [20, 20] };
		await poll();
		mockFlyTo.mockClear();

		await act(async () => renderer!.unmount());
		renderer = null;
		await wait(60000);

		expect(mockFlyTo).not.toHaveBeenCalled();
	});

	it.each([
		// mapUpdateInterval, time since the flight, mode
		[
			40,
			299,
			'centered',
		],
		[
			40,
			301,
			'pannedAway',
		],
		[
			500,
			999,
			'centered',
		],
		[
			500,
			1001,
			'pannedAway',
		],
	])('with an interval of %i ms, %i ms after a flight: %s', async (interval, ms, mode) => {
		const { staleAfterFlight } = await setup(interval);
		expect(await staleAfterFlight(ms)).toBe(mode);
	});

	it('follows a change of the interval while running', async () => {
		const { dispatch, staleAfterFlight } = await setup(40);
		await dispatch({ type: 'interval', payload: 500 });
		expect(await staleAfterFlight(999)).toBe('centered');
	});
});
