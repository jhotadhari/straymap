/**
 * Internal dependencies
 */
import type { FlightKey } from './flightPath';

const GLACIER_FRONT: [number, number] = [-73.043, -50.4763];

/** Flights which can be played by their name. */
export const FLIGHTS: Record<string, FlightKey[]> = {
	// Globe, dive to the Perito Moreno glacier, around its front, up the glacier
	moreno: [
		{ t: 0, center: [-38, -20], zoom: 2.6, heading: 0, tilt: 0 },
		{ t: 2.5, center: [-69, -43], zoom: 3.4, heading: 0, tilt: 0 },
		{ t: 4, center: GLACIER_FRONT, zoom: 5.8, heading: 0, tilt: 0 },
		{ t: 7.5, center: GLACIER_FRONT, zoom: 12.5, heading: -10, tilt: 35 },
		{ t: 9, center: GLACIER_FRONT, zoom: 12.9, heading: 10, tilt: 60 },
		{ t: 16, center: GLACIER_FRONT, zoom: 13.1, heading: 235, tilt: 62 },
		{ t: 20, center: [-73.115, -50.492], zoom: 12.8, heading: 250, tilt: 62 },
	],
	// From the Beagle Channel over the town to the Martial mountains, then along them to Monte Olivia
	ushuaia: [
		{ t: 0, center: [-68.3, -54.83], zoom: 10.8, heading: 0, tilt: 0 },
		{ t: 4, center: [-68.31, -54.808], zoom: 12.4, heading: -25, tilt: 56 },
		{ t: 9, center: [-68.37, -54.79], zoom: 12.9, heading: -35, tilt: 62 },
		{ t: 15, center: [-68.23, -54.765], zoom: 12.6, heading: 65, tilt: 63 },
		{ t: 20, center: [-68.165, -54.738], zoom: 12.9, heading: 80, tilt: 62 },
	],
};
