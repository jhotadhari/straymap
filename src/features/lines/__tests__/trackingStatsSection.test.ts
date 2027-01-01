/**
 * Average speed in the stats of several routes.
 */

/**
 * Internal dependencies
 */
import { buildTrackingStatsSection } from '../components/Stats/LineTrackingStatsRows';

describe('buildTrackingStatsSection', () => {
	it('divides only the length of the covered lines by their moving time', () => {
		const recorded = { id: 1, stats: { length: 1000 } };
		const planned = { id: 2, stats: { length: 5000 } };
		const entries = [
			{
				lineId: 1,
				stats: {
					lineId: 1,
					count: 2,
					maxSpeed: 6,
					startTs: 0,
					endTs: 200_000,
					movingDurationMs: 200_000,
				},
			},
		];

		const section = buildTrackingStatsSection(entries, 2, [recorded, planned]);

		expect(section.values.avgSpeedMps).toBe(5);
		expect(section.coveredCount).toBe(1);
		expect(section.totalCount).toBe(2);
	});
});
