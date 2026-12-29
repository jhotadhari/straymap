/**
 * External dependencies
 */
import type { MapEventResponse } from 'react-native-mapsforge-vtm';

/**
 * Internal dependencies
 */
import { TILT_FROM_ABOVE } from './constants';

/** Whether north is up, as far as one can see. */
export const isNorthUp = (bearing: number) => {
	'worklet';
	const turned = Math.abs(bearing % 360);
	return Math.min(turned, 360 - turned) < 1;
};

/** The map is seen (almost) from above and north isn't up, or it is still tilted a bit. */
export const isTurnedFromAbove = (position: MapEventResponse | null): boolean => {
	const tilt = position?.tilt ?? 0;
	const bearing = position?.bearing ?? 0;
	return tilt < TILT_FROM_ABOVE && (tilt > 0.1 || Math.abs(bearing) > 0.1);
};
