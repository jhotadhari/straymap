/**
 * For which area and tolerance the lines on the map are loaded.
 */

/**
 * Internal dependencies
 */
import { Area, containsArea, expandArea } from '../utils/lineArea';
import { createLineGeomViewTracker } from '../utils/lineGeomView';

const A: Area = [
	0,
	0,
	10,
	10,
];
const B: Area = [
	10,
	0,
	20,
	10,
];

describe('expandArea', () => {
	it('adds a margin and stays on the globe', () => {
		expect(expandArea(A, 0.5)).toEqual([
			-5,
			-5,
			15,
			15,
		]);
		expect(
			expandArea(
				[
					-180,
					-85,
					180,
					85,
				],
				0.5
			)
		).toEqual([
			-180,
			-90,
			180,
			90,
		]);
	});
});

describe('createLineGeomViewTracker', () => {
	it('waits for the map', () => {
		const track = createLineGeomViewTracker();
		expect(track({ bbox: null, zoomLevel: 12, now: 0 })).toBeNull();
		expect(track({ bbox: A, now: 0 })).toBeNull();
		expect(track({ bbox: A, zoomLevel: 12, now: 0 })).toMatchObject({ tolerance: 0.0001 });
	});

	it('returns the same object until the area changes, then the new one at once', () => {
		const track = createLineGeomViewTracker();
		const first = track({ bbox: A, zoomLevel: 12, now: 0 })!;
		expect(track({ bbox: A, zoomLevel: 12.5, now: 40 })).toBe(first);

		const second = track({ bbox: B, zoomLevel: 12.5, now: 80 })!;
		expect(second).not.toBe(first);
		expect(containsArea(second.area, B)).toBe(true);
	});

	it('changes area and tolerance together, once the zoom rests', () => {
		const track = createLineGeomViewTracker();
		const first = track({ bbox: A, zoomLevel: 10.9, now: 0 });
		expect(track({ bbox: B, zoomLevel: 11, now: 40 })).toBe(first);
		expect(track({ bbox: B, zoomLevel: 11.2, now: 120 })).toBe(first);
		expect(track({ bbox: B, zoomLevel: 11.2, now: 200 })).toBe(first);

		const settled = track({ bbox: B, zoomLevel: 11.2, now: 220 })!;
		expect(settled.tolerance).toBe(0.0001);
		expect(containsArea(settled.area, B)).toBe(true);
		expect(track({ bbox: B, zoomLevel: 11.2, now: 260 })).toBe(settled);
	});

	it('does not wait forever while the zoom keeps changing', () => {
		const track = createLineGeomViewTracker();
		const first = track({ bbox: A, zoomLevel: 10.9, now: 0 });
		for (let now = 40; now < 440; now += 40) {
			expect(track({ bbox: B, zoomLevel: 11 + now / 1000, now })).toBe(first);
		}
		const loaded = track({ bbox: B, zoomLevel: 11.44, now: 440 })!;
		expect(loaded.tolerance).toBe(0.0001);
		expect(containsArea(loaded.area, B)).toBe(true);
	});

	it('takes a fixed tolerance at any zoom', () => {
		const track = createLineGeomViewTracker();
		const first = track({ bbox: A, zoomLevel: 4, fixedTolerance: 0.5, now: 0 })!;
		expect(first.tolerance).toBe(0.5);
		expect(track({ bbox: A, zoomLevel: 15, fixedTolerance: 0.5, now: 40 })).toBe(first);
	});
});
