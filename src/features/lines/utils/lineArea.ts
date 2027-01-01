/**
 * External dependencies
 */
import { Position } from 'geojson';

/** [west, south, east, north] in degrees. */
export type Area = [
	number,
	number,
	number,
	number,
];

/** Rounding of the degrees, far below the precision of any line. */
const EPSILON = 1e-9;

/** The area with a margin on each side, as a share of its width and height. */
export const expandArea = (
	[
		west,
		south,
		east,
		north,
	]: Area,
	share: number
): Area => {
	const lng = (east - west) * share;
	const lat = (north - south) * share;
	return [
		Math.max(-180, west - lng),
		Math.max(-90, south - lat),
		Math.min(180, east + lng),
		Math.min(90, north + lat),
	];
};

export const containsArea = (outer: Area, inner: Area): boolean =>
	outer[0] <= inner[0] + EPSILON &&
	outer[1] <= inner[1] + EPSILON &&
	outer[2] >= inner[2] - EPSILON &&
	outer[3] >= inner[3] - EPSILON;

export const areasIntersect = (a: Area, b: Area): boolean =>
	a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

/** The bounding box of a line. */
export const getLineArea = (coordinates: Position[]): Area => {
	const area: Area = [
		Infinity,
		Infinity,
		-Infinity,
		-Infinity,
	];
	for (const [lng, lat] of coordinates) {
		if (lng < area[0]) area[0] = lng;
		if (lat < area[1]) area[1] = lat;
		if (lng > area[2]) area[2] = lng;
		if (lat > area[3]) area[3] = lat;
	}
	return area;
};
