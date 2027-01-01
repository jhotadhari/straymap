/**
 * External dependencies
 */
import { useContext, useMemo, useRef, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMapEventInterval, useViewportBbox } from 'react-native-mapsforge-vtm';

/**
 * Internal dependencies
 */
import { MapContext } from '../../../Context';
import { useAppSelector } from '../../../store/hooks';
import { selectMapUpdateInterval } from '../../general/selectors';
import { selectSelected, selectUseSimplification } from '../selectors';
import type { LoadedLine } from '../db/lineGeomLoader';
import { queryLineGeomsBatch } from '../db/queryFns';
import { createLineGeomViewTracker, LineGeomView } from '../utils/lineGeomView';

/** In degrees, while the simplification is switched off in the settings. */
const TOLERANCE_WITHOUT_SIMPLIFICATION = 0.00004;

const NO_LINES: LoadedLine[] = [];

/** See createLineGeomViewTracker. */
const useLineGeomView = (): LineGeomView | null => {
	const { currentMapEventRef } = useContext(MapContext);
	const mapUpdateInterval = useAppSelector(selectMapUpdateInterval);
	const useSimplification = useAppSelector(selectUseSimplification);
	const bbox = useViewportBbox(currentMapEventRef, mapUpdateInterval);

	const [view, setView] = useState<LineGeomView | null>(null);
	const trackerRef = useRef<ReturnType<typeof createLineGeomViewTracker> | null>(null);

	useMapEventInterval(currentMapEventRef, mapUpdateInterval, (event) => {
		trackerRef.current ??= createLineGeomViewTracker();
		setView(
			trackerRef.current({
				bbox,
				zoomLevel: event?.zoomLevel,
				fixedTolerance: useSimplification ? undefined : TOLERANCE_WITHOUT_SIMPLIFICATION,
				now: Date.now(),
			})
		);
	});

	return view;
};

/**
 * The selected lines in and around the visible area, including system lines.
 * While others are loaded, those from before stay. Components that use this at
 * the same time share the lines.
 */
const useLineGeoms = () => {
	const selectedIds = useAppSelector(selectSelected);
	const view = useLineGeomView();

	const { data, isFetching } = useQuery({
		queryKey: [
			'lineGeomsBatch',
			selectedIds,
			view?.tolerance ?? 0,
			view?.area ?? null,
		] as const,
		queryFn: queryLineGeomsBatch,
		enabled: !!view,
		// The loader keeps the lines, and knows which are still the same.
		gcTime: 0,
		structuralSharing: false,
		placeholderData: keepPreviousData,
	});

	// Deselected lines vanish at once, not with the next result.
	const lines = useMemo(() => {
		if (!data) {
			return NO_LINES;
		}
		const selectedSet = new Set(selectedIds);
		return data.every((line) => selectedSet.has(line.id))
			? data
			: data.filter((line) => selectedSet.has(line.id));
	}, [data, selectedIds]);

	return { lines, isFetching, view };
};

export default useLineGeoms;
