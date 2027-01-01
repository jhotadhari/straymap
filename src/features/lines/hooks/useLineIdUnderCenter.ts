/**
 * External dependencies
 */
import { useContext, useRef, useState } from 'react';
import { PixelRatio } from 'react-native';
import { isEqual } from 'lodash-es';
import { useMapEventInterval } from 'react-native-mapsforge-vtm';

/**
 * Internal dependencies
 */
import { MapContext } from '../../../Context';
import { useAppSelector } from '../../../store/hooks';
import { selectMapUpdateInterval } from '../../general/selectors';
import type { LoadedLine } from '../db/lineGeomLoader';
import { getLineIdsUnderCenter } from '../utils/linesUnderCenter';
import useLineGeoms from './useLineGeoms';

/**
 * Hover threshold for the under-center highlight, in dp — just above the
 * rendered stroke width (3 dp) so the highlight only activates when the
 * map center is visually ON the line.
 */
const LINES_HOVER_THRESHOLD_DP = 4;

/**
 * Returns the ids of all selected lines currently under the map center
 * (point-to-segment screen distance <= {@link LINES_HOVER_THRESHOLD_DP}),
 * as a Set. Multiple lines can overlap at the center position — all of
 * them are included. Includes system lines (routing/track-recording).
 *
 * Checks the lines that LinesMapView renders, and only when the map or the
 * lines changed since the last time. State updates only when the set's content
 * changes.
 */
const useLineIdUnderCenter = (): Set<number> => {
	const mapUpdateInterval = useAppSelector(selectMapUpdateInterval);
	const { currentMapEventRef } = useContext(MapContext);
	const { lines } = useLineGeoms();

	const [underCenterLineIds, setUnderCenterLineIds] = useState<Set<number>>(() => new Set());

	const checkedLinesRef = useRef<LoadedLine[] | null>(null);
	const checkedPositionRef = useRef<(number | undefined)[]>([]);

	useMapEventInterval(currentMapEventRef, mapUpdateInterval, (event) => {
		const center = event?.center;
		if (!center || center.length < 2 || !event.zoomLevel || !lines.length) {
			checkedLinesRef.current = null;
			setUnderCenterLineIds((prev) => (prev.size === 0 ? prev : new Set()));
			return;
		}

		const position = [
			center[0],
			center[1],
			event.zoomLevel,
			event.bearing,
			event.tilt,
			event.tileSize,
		];
		if (checkedLinesRef.current === lines && isEqual(checkedPositionRef.current, position)) {
			return;
		}
		checkedLinesRef.current = lines;
		checkedPositionRef.current = position;

		const hits = getLineIdsUnderCenter({
			lines,
			center: [center[0], center[1]],
			zoom: event.zoomLevel,
			tileSize: event.tileSize ?? 576,
			density: PixelRatio.get(),
			thresholdDp: LINES_HOVER_THRESHOLD_DP,
			view: { bearing: event.bearing, tilt: event.tilt },
		});
		setUnderCenterLineIds((prev) => (isEqual(prev, hits) ? prev : hits));
	});

	return underCenterLineIds;
};

export default useLineIdUnderCenter;
