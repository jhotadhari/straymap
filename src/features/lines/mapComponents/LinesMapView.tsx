/**
 * External dependencies
 */
import React, { FC, memo, useContext, useEffect, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
	LayerPath,
	PathPaint,
	ReindexScope,
	SharedLayer,
	useViewportBbox,
} from 'react-native-mapsforge-vtm';
import {
	LayerPathColorRamp,
	usePathColorRamp,
	calculateSlope,
	ColorRamp,
} from 'react-native-mapsforge-vtm-ext-path-color-ramp';

/**
 * Internal dependencies
 */
import { MapContext } from '../../../Context';
import {
	useAppDispatch,
	useAppSelector,
	useLineColorRamps,
	useSystemLineIds,
} from '../../../store/hooks';
import { addBusyKey, removeBusyKey } from '../../ui/slice';
import { selectSelected, selectLineColors, selectLineWidth, selectUseSimplification } from '../selectors';
import { selectMapUpdateInterval } from '../../general/selectors';
import { queryLineGeomsBatch, queryLinePathCoords } from '../db/queryFns';
import useSimplificationTolerance from '../hooks/useSimplificationTolerance';
import { PALETTE_COLORS } from '../../../constants';
import { linesLayerRegistry } from '../layerRegistry';

const FALLBACK_COLOR = PALETTE_COLORS[0].bg;

/**
 * Renders a single line as a LayerPathColorRamp using the slope metric
 * (same metric + fixed JS-turf simplification as the routing ramp —
 * Z-preserving, see queryLinePathCoords).
 */
const LineColorRampPath: FC<{
	lineId: number;
	colorRamp: ColorRamp;
}> = memo(({ lineId, colorRamp }) => {
	const lineWidth = useAppSelector(selectLineWidth);
	const paintPathRamp = useMemo<PathPaint>(() => ({ strokeWidth: lineWidth }), [lineWidth]);

	const { data: coordinates } = useQuery({
		queryKey: ['linePathCoords', lineId],
		queryFn: queryLinePathCoords,
		gcTime: 1000 * 10,
	});

	const coords = useMemo(
		() =>
			(coordinates ?? []) as [
				number,
				number,
				number,
			][],
		[coordinates]
	);

	const segmentValues = useMemo(
		() => (coords.length > 1 ? calculateSlope(coords) : undefined),
		[coords]
	);

	const { colorRampStops, normalizedValues } = usePathColorRamp({
		coordinates: coords,
		segmentValues,
		colorRamp,
	});

	if (coords.length < 2) {
		return undefined;
	}

	return (
		<LayerPathColorRamp
			coordinates={coords}
			segmentValues={normalizedValues}
			colorRampStops={colorRampStops}
			paint={paintPathRamp}
			onCreate={(response) => {
				linesLayerRegistry.pathUuidByLineId.set(lineId, response.uuid);
			}}
			onRemove={(response) => {
				if (linesLayerRegistry.pathUuidByLineId.get(lineId) === response.uuid) {
					linesLayerRegistry.pathUuidByLineId.delete(lineId);
				}
			}}
		/>
	);
});

const LinesMapView = () => {
	const selectedIds = useAppSelector(selectSelected);
	const useSimplification = useAppSelector(selectUseSimplification);
	const systemLineIds = useSystemLineIds();
	const simplify = useSimplificationTolerance(useSimplification ? undefined : 0.00004);
	const lineColors = useAppSelector(selectLineColors);
	const lineWidth = useAppSelector(selectLineWidth);
	const lineColorRamps = useLineColorRamps();

	const paintByColor = useMemo(() => {
		const map = new Map<string, { strokeColor: `#${string}`; strokeWidth: number }>();
		const addColor = (color: string) => {
			if (!map.has(color)) {
				map.set(color, {
					strokeColor: color as `#${string}`,
					strokeWidth: lineWidth,
				});
			}
		};
		addColor(FALLBACK_COLOR);
		for (const palette of PALETTE_COLORS) {
			addColor(palette.bg);
		}
		return map;
	}, [lineWidth]);

	// ── Diagnostics: trace systemLineIds changes ────────────────────
	const prevSystemLineIdsRef = useRef<Record<string, number>>({});
	useEffect(() => {
		if (!__DEV__ || !globalThis.shouldLog.linesMapView) return;
		const prev = prevSystemLineIdsRef.current;
		const keys = Object.keys(systemLineIds);
		const changed =
			keys.length !== Object.keys(prev).length ||
			keys.some((k) => prev[k] !== systemLineIds[k]);
		if (changed) {
			console.log('[LinesMapView] systemLineIds changed:', {
				prev: JSON.stringify(prev),
				next: JSON.stringify(systemLineIds),
			});
		}
		prevSystemLineIdsRef.current = { ...systemLineIds };
	});

	// ── Diagnostics: trace linesToRender changes ────────────────────
	const prevRenderIdsRef = useRef<number[]>([]);
	useEffect(() => {
		if (!__DEV__ || !globalThis.shouldLog.linesMapView) return;
		const prev = prevRenderIdsRef.current;
		const changed =
			prev.length !== linesToRender.length ||
			prev.some((id, i) => id !== linesToRender[i].id);
		if (changed) {
			const prevIds = prev.map((id) => id);
			const nextIds = linesToRender.map((l) => l.id);
			const added = nextIds.filter((id) => !prevIds.includes(id));
			const removed = prevIds.filter((id) => !nextIds.includes(id));
			console.log('[LinesMapView] linesToRender changed:', {
				prevCount: prev.length,
				nextCount: nextIds.length,
				added,
				removed,
				systemIdSet: [...systemIdSet],
				lineCountFromCache: lines?.length ?? 0,
			});
		}
		prevRenderIdsRef.current = [...linesToRender.map((l) => l.id)];
	});

	// ── Diagnostics: trace query key / simplify changes ─────────────
	const prevSimplifyRef = useRef<number | undefined>(undefined);
	useEffect(() => {
		if (!__DEV__ || !globalThis.shouldLog.linesMapView) return;
		if (prevSimplifyRef.current !== simplify) {
			console.log('[LinesMapView] simplify changed:', {
				prev: prevSimplifyRef.current,
				next: simplify,
				selectedCount: selectedIds.length,
				bbox: queryBbox ? `${queryBbox[0].toFixed(4)},${queryBbox[1].toFixed(4)}` : null,
			});
		}
		prevSimplifyRef.current = simplify;
	});

	// Coarse tile-snapped bbox in the query key — DB-side spatial filter
	// with very infrequent key changes (only on ~150 km+ pans).
	const { currentMapEventRef } = useContext(MapContext);
	const mapUpdateInterval = useAppSelector(selectMapUpdateInterval);
	const queryBbox = useViewportBbox(currentMapEventRef, mapUpdateInterval);

	// Batch query with coarse bbox in the key.  DB filters lines outside
	// the snapped bbox before Simplify(); key only changes on large pans.
	const dispatch = useAppDispatch();

	const { data: lines, isFetching } = useQuery({
		queryKey: [
			'lineGeomsBatch',
			selectedIds,
			simplify ?? 0,
			queryBbox,
		] as const,
		queryFn: queryLineGeomsBatch,
		enabled: simplify !== undefined && selectedIds.length > 0,
		gcTime: 1000 * 10,
		placeholderData: (prev) => (selectedIds.length > 0 ? prev : []),
	});

	// Busy key 'lines:load': tracks batch geometry queries from the DB.
	useEffect(() => {
		if (isFetching && selectedIds.length > 0) {
			dispatch(addBusyKey('lines:load'));
		} else {
			dispatch(removeBusyKey('lines:load'));
		}
	}, [
		isFetching,
		selectedIds.length,
		dispatch,
	]);

	const systemIdSet = useMemo(() => {
		const ids = new Set<number>();
		for (const id of Object.values(systemLineIds)) {
			if (id != null) ids.add(id);
		}
		return ids;
	}, [systemLineIds]);

	// Ramp-rendered lines: selected lines with a feature-declared colour
	// ramp that are not system lines. System lines (e.g. the routing
	// line) render themselves — their ramp declarations only drive the
	// line-list legend column.
	const rampIdSet = useMemo(() => {
		const selectedSet = new Set(selectedIds);
		const ids = new Set<number>();
		for (const id of Object.keys(lineColorRamps).map(Number)) {
			if (selectedSet.has(id) && !systemIdSet.has(id)) {
				ids.add(id);
			}
		}
		return ids;
	}, [
		lineColorRamps,
		selectedIds,
		systemIdSet,
	]);

	const linesToRender = useMemo(() => {
		if (!lines) return [];
		return lines.filter((l) => !systemIdSet.has(l.id) && !rampIdSet.has(l.id));
	}, [
		lines,
		systemIdSet,
		rampIdSet,
	]);

	const pathElements = useMemo(() => {
		if (simplify === undefined || !lines) return undefined;
		// Build a temporary geometry lookup from the current query result.
		// placeholderData ensures `lines` always holds the last successful
		// fetch during a refetch, so no cross-render cache is needed — the
		// Map is created fresh here and garbage-collected when useMemo
		// recalculates.
		const geomByLineId = new Map<number, number[][]>();
		for (const line of lines) {
			if (line.geometry?.coordinates) {
				geomByLineId.set(line.id, line.geometry.coordinates);
			}
		}
		return linesToRender.map((line) => {
			const coords = geomByLineId.get(line.id);
			if (!coords) return undefined;
			const color = lineColors[line.id] ?? FALLBACK_COLOR;
			// Persisted colors may be out of the current palette set —
			// degrade to the fallback paint instead of passing undefined.
			const paint = paintByColor.get(color) ?? paintByColor.get(FALLBACK_COLOR)!;
			return (
				<LayerPath
					key={line.id}
					coordinates={coords}
					paint={paint}
					onCreate={(response) => {
						linesLayerRegistry.pathUuidByLineId.set(line.id, response.uuid);
					}}
					onRemove={(response) => {
						if (linesLayerRegistry.pathUuidByLineId.get(line.id) === response.uuid) {
							linesLayerRegistry.pathUuidByLineId.delete(line.id);
						}
					}}
				/>
			);
		});
	}, [
		linesToRender,
		simplify,
		lines,
		lineColors,
		paintByColor,
	]);

	const rampPathElements = useMemo(
		() =>
			[...rampIdSet].map((id) => (
				<LineColorRampPath
					key={id}
					lineId={id}
					colorRamp={lineColorRamps[id]}
				/>
			)),
		[rampIdSet, lineColorRamps]
	);

	return (
		<ReindexScope order={200}>
			<SharedLayer>{pathElements}</SharedLayer>
			{rampPathElements}
		</ReindexScope>
	);
};

export default LinesMapView;
