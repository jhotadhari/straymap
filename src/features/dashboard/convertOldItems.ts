/**
 * Internal dependencies
 */
import type { DashboardItem } from './types';

/**
 * Up to 0.5.1 one widget, `trackingStats`, showed any of the recording
 * statistics, chosen by its option `statField`. Now each has its own widget.
 */
const TRACKING_STATS: Record<string, string> = {
	distance: 'trackingDistance',
	duration: 'trackingDuration',
	uphill: 'trackingUphill',
	downhill: 'trackingDownhill',
	avgSpeed: 'trackingAvgSpeed',
	pointCount: 'trackingPointCount',
	// The current speed comes from the position, not from the recording.
	speed: 'gnssSpeed',
};

/**
 * Converts stored items of widgets that don't exist any more. Key, place and
 * style stay.
 */
export const convertOldItems = (items: DashboardItem<any>[]): DashboardItem<any>[] =>
	items.map((item) => {
		if (item.elementType !== 'trackingStats') {
			return item;
		}
		const { options, ...rest } = item;
		return {
			...rest,
			elementType: TRACKING_STATS[options?.statField] ?? TRACKING_STATS.distance,
		};
	});
