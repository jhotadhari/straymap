/**
 * External dependencies
 */
import React, { FC, memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { LayerPath, PathPaint, ReindexScope, SharedLayer } from 'react-native-mapsforge-vtm';
import {
	LayerPathColorRamp,
	usePathColorRamp,
	calculateSlope,
	ColorRamp,
} from 'react-native-mapsforge-vtm-ext-path-color-ramp';

/**
 * Internal dependencies
 */
import {
	useAppDispatch,
	useAppSelector,
	useLineColorRamps,
	useSystemLineIds,
} from '../../../store/hooks';
import { addBusyKey, removeBusyKey } from '../../ui/slice';
import { selectSelected, selectLineColors, selectLineWidth } from '../selectors';
import type { LoadedLine } from '../db/lineGeomLoader';
import { queryLinePathCoords } from '../db/queryFns';
import useLineGeoms from '../hooks/useLineGeoms';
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

/**
 * A line in one color. All props and callbacks stay the same as long as the
 * line does, so that the memo and the one of LayerPath can skip it.
 */
const LinePath: FC<{
	lineId: number;
	order: number;
	coordinates: LoadedLine['coordinates'];
	paint: PathPaint;
}> = memo(({ lineId, order, coordinates, paint }) => {
	const handleCreate = useCallback(
		(response: { uuid: string }) => {
			linesLayerRegistry.pathUuidByLineId.set(lineId, response.uuid);
		},
		[lineId]
	);
	const handleRemove = useCallback(
		(response: { uuid: string }) => {
			if (linesLayerRegistry.pathUuidByLineId.get(lineId) === response.uuid) {
				linesLayerRegistry.pathUuidByLineId.delete(lineId);
			}
		},
		[lineId]
	);
	return (
		<LayerPath
			order={order}
			coordinates={coordinates}
			paint={paint}
			onCreate={handleCreate}
			onRemove={handleRemove}
		/>
	);
});

/**
 * In a component of its own, because SharedLayer gives each of its direct
 * children an index that shifts when other lines come or go.
 */
const LinePaths: FC<{
	lines: LoadedLine[];
	lineColors: Record<number, string>;
	paintByColor: Map<string, PathPaint>;
}> = memo(({ lines, lineColors, paintByColor }) => (
	<>
		{lines.map(({ id, order, coordinates }) => (
			<LinePath
				key={id}
				lineId={id}
				order={order}
				coordinates={coordinates}
				// Persisted colors may be out of the current palette set —
				// degrade to the fallback paint instead of passing undefined.
				paint={
					paintByColor.get(lineColors[id] ?? FALLBACK_COLOR) ??
					paintByColor.get(FALLBACK_COLOR)!
				}
			/>
		))}
	</>
));

const LinesMapView = () => {
	const selectedIds = useAppSelector(selectSelected);
	const systemLineIds = useSystemLineIds();
	const { lines, isFetching, view } = useLineGeoms();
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
				lineCountFromCache: lines.length,
			});
		}
		prevRenderIdsRef.current = [...linesToRender.map((l) => l.id)];
	});

	// ── Diagnostics: trace what the lines are loaded for ────────────
	const prevViewRef = useRef(view);
	useEffect(() => {
		if (!__DEV__ || !globalThis.shouldLog.linesMapView) return;
		if (prevViewRef.current !== view) {
			console.log('[LinesMapView] view changed:', {
				prevTolerance: prevViewRef.current?.tolerance,
				nextTolerance: view?.tolerance,
				selectedCount: selectedIds.length,
				area: view?.area.map((degrees) => degrees.toFixed(4)).join(','),
			});
		}
		prevViewRef.current = view;
	});

	const dispatch = useAppDispatch();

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

	const linesToRender = useMemo(
		() => lines.filter((l) => !systemIdSet.has(l.id) && !rampIdSet.has(l.id)),
		[
			lines,
			systemIdSet,
			rampIdSet,
		]
	);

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
			<SharedLayer>
				<LinePaths
					lines={linesToRender}
					lineColors={lineColors}
					paintByColor={paintByColor}
				/>
			</SharedLayer>
			{rampPathElements}
		</ReindexScope>
	);
};

export default LinesMapView;
