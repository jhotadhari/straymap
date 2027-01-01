/**
 * Internal dependencies
 */
import { getLineArea } from '../utils/lineArea';
import { getLineIdsUnderCenter } from '../utils/linesUnderCenter';

const line = (id: number, coordinates: number[][]) => ({
	id,
	order: id,
	coordinates,
	area: getLineArea(coordinates),
});

const check = (
	lines: ReturnType<typeof line>[],
	center: [number, number],
	view: { bearing?: number; tilt?: number } = {}
) => [
	...getLineIdsUnderCenter({
		lines,
		center,
		zoom: 14,
		tileSize: 576,
		density: 3,
		thresholdDp: 4,
		view,
	}),
];

/** About 1 dp at this zoom. */
const DP = 360 / ((576 * 2 ** 14) / 3);

describe('getLineIdsUnderCenter', () => {
	it('finds all lines under the center, also between their points', () => {
		const lines = [
			line(1, [
				[9, 50],
				[11, 50],
			]),
			line(2, [
				[10, 49],
				[10, 51],
			]),
			line(3, [
				[9, 50.5],
				[11, 50.5],
			]),
		];
		expect(check(lines, [10, 50])).toEqual([1, 2]);
	});

	it('counts a line beside the center up to the threshold', () => {
		const lines = [
			line(1, [
				[10, 49],
				[10, 51],
			]),
		];
		expect(check(lines, [10 + 3 * DP, 50])).toEqual([1]);
		expect(check(lines, [10 + 5 * DP, 50])).toEqual([]);
	});

	it('takes into account that the tilt brings lines closer', () => {
		const lines = [
			line(1, [
				[9, 0],
				[11, 0],
			]),
		];
		expect(check(lines, [10, 6 * DP])).toEqual([]);
		expect(check(lines, [10, 6 * DP], { tilt: 60 })).toEqual([1]);
	});

	it('leaves out a line whose bounding box has the center, but not the line', () => {
		expect(
			check(
				[
					line(1, [
						[9, 49],
						[9, 51],
						[11, 51],
					]),
				],
				[10, 50]
			)
		).toEqual([]);
	});

	it('finds a line across the date line', () => {
		expect(
			check(
				[
					line(1, [
						[179, 10],
						[-179, 10],
					]),
				],
				[180, 10]
			)
		).toEqual([1]);
	});
});
