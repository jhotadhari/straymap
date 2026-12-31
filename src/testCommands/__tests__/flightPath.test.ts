/**
 * Internal dependencies
 */
import { createFlightPath, FlightKey, parseFlightKeys } from '../flightPath';
import { FLIGHTS } from '../flights';

const key = (t: number, values: Partial<FlightKey> = {}): FlightKey => ({
	t,
	center: [10, 45],
	zoom: 10,
	heading: 0,
	tilt: 0,
	...values,
});

const keys = [
	key(0),
	key(2, { center: [11, 46], zoom: 12, heading: 90, tilt: 60 }),
	key(6, { center: [11, 46], zoom: 12, heading: 400, tilt: 60 }),
];

describe('createFlightPath', () => {
	const { pose, seconds } = createFlightPath(keys);

	it('lasts until the last key', () => {
		expect(seconds).toBe(6);
	});

	it('passes through every key', () => {
		for (const { t, center, zoom, heading, tilt } of keys) {
			const p = pose(t);
			expect(p.center[0]).toBeCloseTo(center[0], 9);
			expect(p.center[1]).toBeCloseTo(center[1], 9);
			expect(p.zoomLevel).toBeCloseTo(zoom, 9);
			expect(p.tilt).toBeCloseTo(tilt, 9);
			// The map is turned, not the viewer.
			expect(p.bearing).toBeCloseTo(-heading % 360, 9);
		}
	});

	it('stays at the ends outside of its time', () => {
		expect(pose(-1)).toEqual(pose(0));
		expect(pose(100)).toEqual(pose(6));
	});

	it('never overshoots and rests where the values do not change', () => {
		for (let t = 0; t <= 6; t += 0.05) {
			const p = pose(t);
			expect(p.zoomLevel).toBeGreaterThanOrEqual(10);
			expect(p.zoomLevel).toBeLessThanOrEqual(12 + 1e-9);
			t >= 2 && expect(p.zoomLevel).toBeCloseTo(12, 9);
		}
	});

	it('starts and ends slowly', () => {
		const step = (from: number) => pose(from + 0.01).zoomLevel - pose(from).zoomLevel;
		expect(step(0)).toBeLessThan(step(1) / 10);
	});

	it('has no jumps', () => {
		for (let t = 0; t < 6; t += 1 / 60) {
			// -359° and 0° are a degree apart.
			const turn = (pose(t + 1 / 60).bearing - pose(t).bearing) % 360;
			expect(Math.min(Math.abs(turn), 360 - Math.abs(turn))).toBeLessThan(5);
		}
	});

	it('has built-in flights which are valid', () => {
		for (const flight of Object.values(FLIGHTS)) {
			expect(parseFlightKeys(flight)).toEqual(flight);
		}
	});
});

describe('parseFlightKeys', () => {
	it.each([
		['not a list', {}],
		['a single key', [key(0)]],
		['not starting at 0', [key(1), key(2)]],
		['time not increasing', [key(0), key(0)]],
		['no center', [key(0), { ...key(1), center: undefined }]],
		['a latitude beyond the map', [key(0), key(1, { center: [0, 89] })]],
		['a longitude out of range', [key(0), key(1, { center: [181, 0] })]],
		['text as zoom', [key(0), key(1, { zoom: '3' as unknown as number })]],
		['no tilt', [key(0), { ...key(1), tilt: undefined }]],
		['no heading', [key(0), { ...key(1), heading: NaN }]],
	])('rejects %s', (_name, value) => {
		expect(() => parseFlightKeys(value)).toThrow();
	});
});
