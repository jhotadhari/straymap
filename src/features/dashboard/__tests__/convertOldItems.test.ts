/**
 * Internal dependencies
 */
import gnssSpeed from '../../gnss/dashboardWidgets/gnssSpeed';
import trackingWidgets from '../../trackRecording/dashboardWidgets/trackingStats';
import { convertOldItems } from '../convertOldItems';

const existing = [...trackingWidgets, gnssSpeed].map(({ key }) => key);

const old = (statField?: string) => ({
	key: 'a',
	elementType: 'trackingStats',
	...(statField ? { options: { statField } } : {}),
});

describe('convertOldItems', () => {
	it.each([
		['distance', 'trackingDistance'],
		['duration', 'trackingDuration'],
		['uphill', 'trackingUphill'],
		['downhill', 'trackingDownhill'],
		['speed', 'gnssSpeed'],
		['avgSpeed', 'trackingAvgSpeed'],
		['pointCount', 'trackingPointCount'],
		// Never changed in 0.5.1: it showed the distance.
		[undefined, 'trackingDistance'],
		['unknown', 'trackingDistance'],
	])('the old widget with %s becomes %s', (statField, elementType) => {
		expect(convertOldItems([old(statField)])).toEqual([{ key: 'a', elementType }]);
		expect(existing).toContain(elementType);
	});

	it('keeps place, key and style, and leaves other items alone', () => {
		const zoom = { key: 'z', elementType: 'zoomLevel', options: { statField: 'speed' } };
		expect(
			convertOldItems([
				zoom,
				{ ...old('uphill'), fontSize: 30, showLabel: true },
				zoom,
			])
		).toEqual([
			zoom,
			{ key: 'a', elementType: 'trackingUphill', fontSize: 30, showLabel: true },
			zoom,
		]);
	});
});
