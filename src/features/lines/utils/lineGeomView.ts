/**
 * Internal dependencies
 */
import { Area, expandArea } from './lineArea';

/** What the lines on the map are loaded for. */
export interface LineGeomView {
	area: Area;
	/** In degrees, see Simplify() of SpatiaLite. */
	tolerance: number;
}

/**
 * Margin around the visible area, as a share of its size. The visible area is
 * already rounded to tiles which are larger than the screen.
 */
const AREA_MARGIN = 0.25;

/** How long the zoom has to rest before lines are loaded for another tolerance. */
const ZOOM_SETTLE_MS = 100;

/** Load anyway after this time, or new areas stay empty during a long zoom. */
const ZOOM_MAX_WAIT_MS = 400;

export const getSimplification = (zoomLevel: number) => {
	switch (true) {
		case zoomLevel >= 14:
			return 0.00001;
		case zoomLevel >= 11:
			return 0.0001;
		case zoomLevel >= 8:
			return 0.0005;
		case zoomLevel >= 5:
			return 0.003;
		default:
			return 0.03;
	}
};

/**
 * Follows the map and says what lines to load. Call it regularly: it returns
 * the same object until something else has to be loaded.
 *
 * Area and tolerance only change together. While the zoom is on its way to
 * another tolerance, the area waits too (for a limited time), otherwise the
 * lines of the new area would be loaded twice.
 */
export const createLineGeomViewTracker = () => {
	let view: LineGeomView | null = null;
	let viewBbox: Area | null = null;
	let lastZoom: number | undefined;
	let zoomChangedAt = 0;
	/** Since when another tolerance is needed than the one of the view. */
	let waitingSince: number | null = null;

	return ({
		bbox,
		zoomLevel,
		fixedTolerance,
		now,
	}: {
		/** The visible area, the same array as long as it doesn't change. */
		bbox: Area | null;
		zoomLevel?: number;
		/** Instead of the one for the zoom. */
		fixedTolerance?: number;
		/** Time in ms. */
		now: number;
	}): LineGeomView | null => {
		if (!bbox || zoomLevel === undefined) {
			return view;
		}
		if (zoomLevel !== lastZoom) {
			lastZoom = zoomLevel;
			zoomChangedAt = now;
		}
		const tolerance = fixedTolerance ?? getSimplification(zoomLevel);
		if (view) {
			if (tolerance === view.tolerance) {
				waitingSince = null;
				if (bbox === viewBbox) {
					return view;
				}
			} else {
				waitingSince ??= now;
				if (now - zoomChangedAt < ZOOM_SETTLE_MS && now - waitingSince < ZOOM_MAX_WAIT_MS) {
					return view;
				}
			}
		}
		waitingSince = null;
		viewBbox = bbox;
		view = { area: expandArea(bbox, AREA_MARGIN), tolerance };
		return view;
	};
};
