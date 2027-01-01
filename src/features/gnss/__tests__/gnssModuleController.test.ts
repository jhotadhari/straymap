/**
 * Tests for the GNSS module lifecycle controller: the pure filter rule
 * and what reaches the store from the native position events.
 */

/**
 * External dependencies
 */
import { DeviceEventEmitter } from 'react-native';
import { GnssModule } from 'react-native-mapsforge-vtm';

/**
 * Internal dependencies
 */
import { store } from '../../../store/store';
import { writeGnssPosition } from '../../trackRecording/slice';
import { setIsActive } from '../slice';
import {
	initGnssModuleController,
	resolveGnssFilter,
	setSurfacePresent,
	GnssControllerState,
} from '../gnssModuleController';

const base: GnssControllerState = {
	gnssIsActive: false,
	isRecording: false,
	resumePending: false,
	surfacePresent: true,
	minDistance: 5,
	minTime: 2,
	minPrecision: 20,
	useDemAltitude: true,
};

describe('resolveGnssFilter', () => {
	it('stops the listener when nothing is active', () => {
		expect(resolveGnssFilter({ ...base })).toBeNull();
	});

	it('uses the relaxed idle filter for plain GNSS activation', () => {
		expect(resolveGnssFilter({ ...base, gnssIsActive: true })).toEqual({
			minDistanceMeters: 0,
			minTimeSec: 1,
			minAccuracyMeters: 100,
			provider: 'satellite',
			altitudeSource: 'dem-preferred',
		});
	});

	it('uses the recording gate while recording', () => {
		expect(resolveGnssFilter({ ...base, isRecording: true })).toEqual({
			minDistanceMeters: 5,
			minTimeSec: 2,
			minAccuracyMeters: 20,
			provider: 'satellite',
			altitudeSource: 'dem-preferred',
		});
	});

	it('uses gnss-only altitude when the DEM toggle is off', () => {
		expect(resolveGnssFilter({ ...base, isRecording: true, useDemAltitude: false })).toEqual(
			expect.objectContaining({ altitudeSource: 'gnss-only' })
		);
	});

	it('stops plain GNSS when the surface is gone (battery rule)', () => {
		expect(
			resolveGnssFilter({ ...base, gnssIsActive: true, surfacePresent: false })
		).toBeNull();
	});

	it('keeps a recording alive without a surface (background recording)', () => {
		expect(resolveGnssFilter({ ...base, isRecording: true, surfacePresent: false })).toEqual(
			expect.objectContaining({ minDistanceMeters: 5 })
		);
	});

	it('keeps a pending resume alive without a surface', () => {
		expect(
			resolveGnssFilter({ ...base, resumePending: true, surfacePresent: false })
		).not.toBeNull();
	});

	it('the recording gate wins when recording and GNSS-on coexist', () => {
		expect(resolveGnssFilter({ ...base, gnssIsActive: true, isRecording: true })).toEqual(
			expect.objectContaining({ minDistanceMeters: 5 })
		);
	});
});

describe('native position events', () => {
	const fix = {
		lng: 8.5,
		lat: 50.25,
		altitude: 120,
		gnssAltitude: 120,
		elevationSource: 'gnss',
		bearing: 90,
		accuracy: 4,
		speed: 5,
		timestamp: 1000,
	};
	// What the wrapper sends when the listener can't start.
	const failure = {
		...fix,
		lng: 0,
		lat: 0,
		altitude: null,
		gnssAltitude: null,
		elevationSource: 'none',
		errorMsg: 'gps provider requires ACCESS_FINE_LOCATION permission',
	};
	let dispatch: jest.SpyInstance;

	const written = () =>
		dispatch.mock.calls.map(([action]) => action).filter(writeGnssPosition.match);

	beforeAll(() => initGnssModuleController());

	beforeEach(() => {
		jest.spyOn(console, 'error').mockImplementation(() => {});
		dispatch = jest.spyOn(store, 'dispatch');
	});

	afterEach(() => jest.restoreAllMocks());

	it('passes a fix on to the marker and the recording', () => {
		DeviceEventEmitter.emit('onGnssLive', fix);
		DeviceEventEmitter.emit('onGnssPosition', fix);

		expect(store.getState().gnss.position).toEqual(expect.objectContaining({ lng: 8.5 }));
		expect(written()).toHaveLength(1);
	});

	it('never takes a failed listener start for a position at 0/0', () => {
		DeviceEventEmitter.emit('onGnssLive', failure);
		DeviceEventEmitter.emit('onGnssPosition', failure);

		expect(dispatch).not.toHaveBeenCalled();
	});
});

describe('setSurfacePresent', () => {
	afterEach(() => jest.restoreAllMocks());

	it('keeps plain GNSS on when the old surface unmounts after the new one mounted', () => {
		initGnssModuleController();
		store.dispatch(setIsActive(true));
		const setFilter = jest.spyOn(GnssModule, 'setFilter');
		setSurfacePresent(true);

		setSurfacePresent(true);
		setSurfacePresent(false);

		expect(setFilter).toHaveBeenLastCalledWith(expect.objectContaining({ minTimeSec: 1 }));

		setSurfacePresent(false);

		expect(setFilter).toHaveBeenLastCalledWith(null);
	});
});
