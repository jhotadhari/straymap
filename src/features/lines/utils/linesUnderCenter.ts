/**
 * Internal dependencies
 */
import { MapView, projectLngLatToCenterDpOffset } from '../../routing/utils';
import type { LoadedLine } from '../db/lineGeomLoader';
import type { Area } from './lineArea';

/**
 * Whether the center may be within `margin` degrees of something in the area.
 * A line that crosses the date line has an area around the whole world.
 */
const isNearArea = ([lng, lat]: [number, number], area: Area, margin: number) => {
	if (lat < area[1] - margin || lat > area[3] + margin) {
		return false;
	}
	return (
		area[2] - area[0] > 180 ||
		[
			lng,
			lng - 360,
			lng + 360,
		].some((x) => x >= area[0] - margin && x <= area[2] + margin)
	);
};

/**
 * The ids of all lines that are at most `thresholdDp` away from the map center
 * on the screen. Measures to the segments, so the gaps between the points of a
 * simplified line count too.
 */
export const getLineIdsUnderCenter = ({
	lines,
	center,
	zoom,
	tileSize,
	density,
	thresholdDp,
	view,
}: {
	lines: LoadedLine[];
	center: [number, number];
	zoom: number;
	tileSize: number;
	density: number;
	thresholdDp: number;
	view: MapView;
}): Set<number> => {
	const hits = new Set<number>();

	// The threshold in degrees of longitude. A degree of latitude is never
	// smaller on the map. The tilt shortens distances on the screen.
	const worldDp = (tileSize * Math.pow(2, zoom)) / (density > 0 ? density : 1);
	const tiltFactor = Math.max(0.1, Math.cos(((view.tilt ?? 0) * Math.PI) / 180));
	const margin = ((thresholdDp / tiltFactor) * 360) / worldDp;

	for (const { id, area, coordinates } of lines) {
		// Much cheaper than to project every point.
		if (!isNearArea(center, area, margin)) {
			continue;
		}
		let minDistance = Infinity;
		let prevX: number | undefined;
		let prevY: number | undefined;
		for (const coord of coordinates) {
			const [dx, dy] = projectLngLatToCenterDpOffset(
				center,
				[coord[0], coord[1]],
				zoom,
				tileSize,
				density,
				view
			);
			if (prevX !== undefined && prevY !== undefined) {
				const abx = dx - prevX;
				const aby = dy - prevY;
				const abLen2 = abx * abx + aby * aby;
				let fraction = abLen2 > 0 ? -(prevX * abx + prevY * aby) / abLen2 : 0;
				fraction = Math.max(0, Math.min(1, fraction));
				minDistance = Math.min(
					minDistance,
					Math.hypot(prevX + abx * fraction, prevY + aby * fraction)
				);
			} else {
				minDistance = Math.hypot(dx, dy);
			}
			prevX = dx;
			prevY = dy;
		}
		if (minDistance <= thresholdDp) {
			hits.add(id);
		}
	}

	return hits;
};
