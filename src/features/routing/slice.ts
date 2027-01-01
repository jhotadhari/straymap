/**
 * External dependencies
 */
import type { PayloadAction } from '@reduxjs/toolkit';
import { createSlice } from '@reduxjs/toolkit';
import { difference, get } from 'lodash-es';
import { QueryClient } from '@tanstack/react-query';
import { isAvailable } from 'react-native-brouter/geojson';
import { lineString } from '@turf/turf';

/**
 * Internal dependencies
 */
import { SliceSettingsBase } from '../../types';
import { LastProfiles, Route, RoutingPoint, RoutingProfile, RoutingSegment } from './types';
import { AppThunk } from '../../store/store';
import {
	aggregateSegmentsToCoords,
	getCoordsFromRouting,
	getPathCoords,
	getSegmentRecordId,
	resolveProfileForPoint,
} from './utils';
import { setLineSelected } from '../lines/slice';
import { createLines, updateLine, lineAddTag, deleteLine } from '../lines/db/actionsLine';
import {
	invalidateTagsTable,
	invalidateLinesQueries,
	invalidateLineGeomQueries,
	invalidateLineGeomQueriesForLine,
} from '../lines/db/queryFns';
import { ensureTagByLabel } from '../lines/db/actionsTag';
import { updateRoute } from './db/actionsRoute';
import { queryRoute } from './db/queryFns';
import { fetchRoutes } from './db/fetch';
import { routesAwaitingLine, withRouteLock } from './routeLock';
import { selectIsRouting } from './selectors';
import { dbConnection } from '../dbLoader/DBConnection';
import { pointsCoordsAreOverlapping } from '../../lib/utils';
import { clampLineWidth } from '../../lib/lineWidth';
import {
	DEFAULT_LAST_PROFILES,
	DEFAULT_PROFILE,
	DEFAULT_ROUTING_LINE_WIDTH,
	ROUTING_SIMPLIFY_TOLERANCE,
} from './constants';

export interface RoutingSettings {
	isRouting: false | number; // false or routeId.
	routingLineId: null | number;
	lastProfiles: LastProfiles;
	/** Routing line width (dp), clamped. Drives the coloured ramp path. */
	lineWidth: number;
}

export interface RoutingState extends SliceSettingsBase, RoutingSettings {
	brouterAvailable: null | boolean; // null = unchecked, boolean = result of checkBrouterAvailability
	segments: Record<
		string, // fromId_toId
		RoutingSegment
	>;
	/**
	 * Concatenated simplified coordinates of the active route (render
	 * consistent with RoutingMapView's ramp), computed in processRouting.
	 * Feeds the chart bottom drawer content.
	 */
	pathCoords: number[][];
	/**
	 * Waypoint currently being moved by the gesture-workaround move/drop
	 * flow. Follows the map center (preview rendered by RoutingMapView)
	 * until dropped, or cleared on route switch/stop. Runtime state —
	 * not persisted to storage.
	 */
	movedPointId: number | null;
}

export const initialSettings: RoutingSettings = {
	isRouting: false,
	routingLineId: null,
	lastProfiles: DEFAULT_LAST_PROFILES,
	lineWidth: DEFAULT_ROUTING_LINE_WIDTH,
};

const initialState: RoutingState = {
	initialized: false,
	brouterAvailable: null,
	segments: {},
	pathCoords: [],
	movedPointId: null,
	...initialSettings,
};

// Slices contain Redux reducer logic for updating state, and
// generate actions that can be dispatched to trigger those updates.
export const routingSlice = createSlice({
	name: 'routing',
	initialState,
	reducers: {
		setInitialized: (state, action: PayloadAction<boolean>) => {
			state.initialized = action.payload;
		},
		setBrouterAvailable: (state, action: PayloadAction<boolean>) => {
			state.brouterAvailable = action.payload;
		},
		setIsRouting: (state, action: PayloadAction<RoutingState['isRouting']>) => {
			state.segments = {};
			state.pathCoords = [];
			state.movedPointId = null;
			state.isRouting = action.payload;
			state.routingLineId = null;
		},
		setMovedPointId: (state, action: PayloadAction<number | null>) => {
			state.movedPointId = action.payload;
		},
		setRoutingLineId: (state, action: PayloadAction<RoutingState['routingLineId']>) => {
			state.routingLineId = action.payload;
		},
		setLineWidth: (state, action: PayloadAction<number>) => {
			state.lineWidth = clampLineWidth(action.payload);
		},
		setPathCoords: (state, action: PayloadAction<RoutingState['pathCoords']>) => {
			state.pathCoords = action.payload;
		},
		setLastProfiles: (state, action: PayloadAction<RoutingState['lastProfiles']>) => {
			state.lastProfiles = action.payload;
		},
		setLastProfile: (state, action: PayloadAction<RoutingProfile>) => {
			state.lastProfiles.provider = action.payload.provider;
			state.lastProfiles.profiles[action.payload.provider] = action.payload;
		},
		setSegment: (state, action: PayloadAction<RoutingSegment>) => {
			const segmentRecordId = getSegmentRecordId(action.payload);
			state.segments[segmentRecordId] = action.payload;
		},
		deleteSegments: (state, action: PayloadAction<(RoutingSegment | string)[]>) => {
			action.payload.forEach((segOrId) => {
				const segmentRecordId =
					'string' === typeof segOrId ? segOrId : getSegmentRecordId(segOrId);
				if (Object.keys(state.segments).includes(segmentRecordId)) {
					delete state.segments[segmentRecordId];
				}
			});
		},
	},
});

// Export the generated action creators for use in components.
export const {
	setInitialized,
	setBrouterAvailable,
	setIsRouting: setIsRoutingAction,
	setRoutingLineId,
	setLineWidth,
	setPathCoords,
	setLastProfiles,
	setLastProfile,
	setSegment,
	deleteSegments,
	setMovedPointId,
} = routingSlice.actions;

// Export the slice reducer for use in the store configuration
export default routingSlice.reducer;

export const checkBrouterAvailability = (): AppThunk => {
	return async (dispatch) => {
		try {
			const available = await isAvailable();
			dispatch(routingSlice.actions.setBrouterAvailable(available));
		} catch {
			dispatch(routingSlice.actions.setBrouterAvailable(false));
		}
	};
};

export const setIsRouting = (
	newIsRouting: number | false,
	options?: {
		/** For callers who delete the route and its line themselves. */
		skipLineCleanup?: boolean;
	}
): AppThunk => {
	return (dispatch, getState) => {
		const isRouting = selectIsRouting(getState());

		if (isRouting !== newIsRouting) {
			// The listener in connectStorage.ts auto-dispatches
			// processRouting({ updateLine: false }), which fetches
			// the route from DB and restores routingLineId from there.
			dispatch(routingSlice.actions.setIsRouting(newIsRouting));

			if (!newIsRouting && !options?.skipLineCleanup) {
				if (__DEV__ && globalThis.shouldLog.linesMapView) {
					console.log(
						'[setIsRouting] exiting routing mode:',
						'isRouting=',
						isRouting,
						'newIsRouting=',
						newIsRouting
					);
				}
				dbConnection?.queryClient &&
					dbConnection.queryClient
						.refetchQueries({
							queryKey: ['route', isRouting],
						})
						.then(async () => {
							const { line_id, points } =
								(await dbConnection.queryClient!.fetchQuery({
									queryKey: ['route', isRouting],
									queryFn: queryRoute,
								})) || {};
							if (
								line_id &&
								(!points ||
									points.length < 2 ||
									// All at the same spot: the line leads nowhere.
									points.every((point) =>
										pointsCoordsAreOverlapping(
											points[0].geometry.coordinates,
											point.geometry.coordinates
										)
									))
							) {
								dispatch(setLineSelected(line_id, false));
								await deleteLine(line_id);
								await invalidateLinesQueries(dbConnection.queryClient!);
								await invalidateTagsTable(dbConnection.queryClient!);
								if (__DEV__ && globalThis.shouldLog.linesMapView) {
									console.log(
										'[setIsRouting] deleted orphaned routing line:',
										line_id
									);
								}
							}
							// Invalidate geometry queries so LinesMapView
							// picks up the final line geometry now that the
							// routing line is no longer a system line.
							await invalidateLineGeomQueries(dbConnection.queryClient!);
							if (__DEV__ && globalThis.shouldLog.linesMapView) {
								console.log(
									'[setIsRouting] invalidated lineGeom queries (routing exit)'
								);
							}
						});
			} else if (isRouting && newIsRouting && dbConnection?.queryClient) {
				// Switched to another route: the line of the one before is
				// drawn by LinesMapView now, and may have been edited.
				invalidateLineGeomQueries(dbConnection.queryClient);
			}
		}
	};
};

export const deleteSegmentByKeyVal = (key: keyof RoutingSegment, val: any): AppThunk => {
	return (dispatch, getState) => {
		const {
			routing: { segments },
		} = getState();
		const segment = Object.values(segments).find((seg) => get(seg, key) === val);
		if (segment) {
			dispatch(routingSlice.actions.deleteSegments([segment]));
		}
	};
};

const getPointsForRouteId = async (routeId: number | false, queryClient: QueryClient) => {
	if (routeId === false) {
		return { points: [] as RoutingPoint[], profile: undefined as RoutingProfile | undefined };
	}
	await queryClient.refetchQueries({
		queryKey: ['route', routeId],
	});
	const route = (await queryClient.fetchQuery({
		queryKey: ['route', routeId],
		queryFn: queryRoute,
	})) as Route | null;
	return {
		points: route?.points ?? [],
		profile: route?.profile,
	};
};

/*
 * Main routing pipeline. Fetches the route's points from DB, resolves
 * each point's effective profile via resolveProfileForPoint, calls BRouter
 * for each consecutive pair, aggregates coordinates into a line geometry,
 * and stores the result in the lines table linked to the route.
 *
 * When updateLine === false (used by initializeFromStorage / route restore),
 * only the segment state is recomputed — the line geometry is assumed correct.
 *
 * Always deletes stale segments that no longer map to existing point pairs.
 * New/changed segments are only fetched if no cached segment exists or if
 * the existing one is still in fetch state without positions.
 */
export const processRouting = (
	queryClient: QueryClient,
	options?: {
		updateLine?: boolean; // defaults to true. Only initializeFromStorage will call that with false.
	}
): AppThunk => {
	return async (dispatch, getState) => {
		if (!queryClient) {
			return;
		}

		const {
			routing: { segments, isRouting: routeId },
		} = getState();

		const { points, profile: routeProfile } = await getPointsForRouteId(routeId, queryClient);

		const { lastProfiles } = getState().routing;
		// Fall back to DEFAULT_PROFILE when persisted lastProfiles is
		// corrupted (provider key missing from profiles) — otherwise
		// resolveProfileForPoint returns undefined and .provider access
		// in getPathCoords throws inside the thunk.
		const effectiveRouteProfile =
			routeProfile ?? lastProfiles.profiles[lastProfiles.provider] ?? DEFAULT_PROFILE;

		// Delete segments not used anymore.
		const newSegmentRecordIds = points
			.map((point, pointIdx) => {
				if (pointIdx >= points.length - 1) {
					return;
				}
				const nextPoint = points[pointIdx + 1];
				return getSegmentRecordId({
					fromId: point.id,
					toId: nextPoint.id,
				});
			})
			.filter((a) => undefined !== a);
		dispatch(
			routingSlice.actions.deleteSegments(
				difference(Object.keys(segments), newSegmentRecordIds)
			)
		);

		const updatedSegments = await new Promise<Record<string, RoutingSegment>>(
			(resolveOuter) => {
				// Only publish segments to Redux while this route is still
				// active — stopping routing mid-computation clears the
				// slice, and a late per-segment dispatch would repopulate
				// stale segment state for a route that's no longer active.
				const dispatchSegmentIfActive = (segment: RoutingSegment) => {
					if (selectIsRouting(getState()) === routeId) {
						dispatch(routingSlice.actions.setSegment(segment));
					}
				};
				points
					.reduce(
						(segmentsPromise, point, pointIdx) => {
							return segmentsPromise.then((newSegments) => {
								return new Promise((resolve) => {
									if (pointIdx >= points.length - 1) {
										resolve(newSegments);
										return;
									}

									const nextPoint = points[pointIdx + 1];

									const segmentRecordId = getSegmentRecordId({
										fromId: point.id,
										toId: nextPoint.id,
									});

									const segment = get(segments, segmentRecordId);

									if (segment && (!segment.isFetching || segment.positions)) {
										newSegments[segmentRecordId] = segment;
										resolve(newSegments);
										return;
									}

									const newSegment: RoutingSegment = {
										...(segment ?? {}),
										fromId: point.id,
										toId: nextPoint.id,
										isFetching: true,
									};

									newSegments[segmentRecordId] = newSegment;

									if (
										pointsCoordsAreOverlapping(
											point.geometry.coordinates,
											nextPoint.geometry.coordinates
										)
									) {
										newSegment.errorMsg = 'routing.pointsAreOverlapping';
										newSegment.isFetching = false;
										newSegments[segmentRecordId] = newSegment;
										dispatchSegmentIfActive(newSegment);
										resolve(newSegments);
									} else {
										dispatchSegmentIfActive({
											...newSegment, // spread, because it has to be a new reference. Otherwise newSegment would be read only after dispatching it.
										});

										const waypoints: number[][] = [
											[
												point.geometry.coordinates[0],
												point.geometry.coordinates[1],
											],
											[
												nextPoint.geometry.coordinates[0],
												nextPoint.geometry.coordinates[1],
											],
										];

										getCoordsFromRouting({
											waypoints,
											profile: resolveProfileForPoint(
												point,
												pointIdx,
												points,
												effectiveRouteProfile
											),
										})
											.then((coords) => {
												newSegment.positions = coords;
												newSegment.isFetching = false;
												newSegments[segmentRecordId] = newSegment;
												dispatchSegmentIfActive(newSegment);
												resolve(newSegments);
											})
											.catch((errorMsg) => {
												newSegment.errorMsg = errorMsg;
												newSegment.isFetching = false;
												newSegments[segmentRecordId] = newSegment;
												dispatchSegmentIfActive(newSegment);
												resolve(newSegments);
											});
									}
								});
							});
						},
						Promise.resolve({} as Record<string, RoutingSegment>)
					)
					.then((newSegments) => {
						resolveOuter(newSegments);
					});
			}
		);

		// Publish the render-consistent simplified coordinates for the
		// chart (matches RoutingMapView's ramp geometry). Guard like the
		// rest of this thunk: the user may have stopped routing (or
		// switched routes) while BRouter was computing — the reducer
		// already cleared pathCoords, don't repopulate stale ones.
		const pathCoords = getPathCoords(
			points,
			updatedSegments,
			ROUTING_SIMPLIFY_TOLERANCE,
			effectiveRouteProfile
		);
		if (selectIsRouting(getState()) === routeId) {
			dispatch(routingSlice.actions.setPathCoords(pathCoords));
		}

		if (routeId) {
			if (false !== options?.updateLine) {
				const { lineId, isNew } = await updateLineFromSegments(
					routeId,
					Object.values(updatedSegments),
					queryClient
				); // Invalidate the route query BEFORE dispatching
				// setLineSelected so LinesMapView sees the updated
				// routingLineId and can skip the routing line.
				await queryClient.invalidateQueries({ queryKey: ['route', routeId] });
				// Re-check routing state after async segment work —
				// the user may have stopped routing while BRouter was
				// computing, and the reducer already cleared
				// routingLineId.  Don't resurrect it.
				const routingStillActive = selectIsRouting(getState()) === routeId;
				if (lineId) {
					if (routingStillActive) {
						dispatch(setRoutingLineId(lineId));
						dispatch(setLineSelected(lineId, true));
					} else {
						if (routesAwaitingLine.delete(routeId)) {
							dispatch(setLineSelected(lineId, true));
						}
						await invalidateLineGeomQueries(queryClient);
					}
					await invalidateLineGeomQueriesForLine(queryClient, lineId);
					await queryClient.invalidateQueries({ queryKey: ['linePathCoords', lineId] });
					await invalidateLinesQueries(queryClient);
					await queryClient.invalidateQueries({ queryKey: ['routeForLine', lineId] });
				}
				if (isNew) {
					await invalidateLinesQueries(queryClient);
				}
			} else {
				// On restore from persistence (updateLine: false),
				// re-select the routing line so it appears in the list.
				// Fetch line_id from DB directly — Redux routingLineId
				// may still be null because setIsRoutingAction clears it.
				await queryClient.refetchQueries({
					queryKey: ['route', routeId],
				});
				const route = await queryClient.fetchQuery({
					queryKey: ['route', routeId],
					queryFn: queryRoute,
				});
				// Same guard as above: routing may have been stopped
				// during the async DB fetch.
				const routingStillActive = selectIsRouting(getState()) === routeId;
				if (route?.line_id) {
					if (routingStillActive) {
						dispatch(setRoutingLineId(route.line_id));
						dispatch(setLineSelected(route.line_id, true));
					}
					await invalidateLineGeomQueriesForLine(queryClient, route.line_id);
					await queryClient.invalidateQueries({
						queryKey: ['linePathCoords', route.line_id],
					});
					await invalidateLinesQueries(queryClient);
				}
				await queryClient.invalidateQueries({ queryKey: ['route', routeId] });
			}
		}
	};
};

const updateLineFromSegments = async (
	routeId: number,
	segments: RoutingSegment[],
	queryClient: QueryClient
): Promise<{ lineId?: number; isNew?: boolean }> => {
	if (!routeId) {
		return {};
	}
	// Locked, so the route can't be deleted between reading it here and
	// writing its line.
	return withRouteLock(routeId, () => writeLineFromSegments(routeId, segments, queryClient));
};

const writeLineFromSegments = async (
	routeId: number,
	segments: RoutingSegment[],
	queryClient: QueryClient
) => {
	const segmentsEmpty = !segments.some((seg) => (seg?.positions?.length ?? 0) > 1);

	queryClient &&
		(await queryClient.refetchQueries({
			queryKey: ['route', routeId],
		}));
	const route = (await fetchRoutes({ routeId }))[0];
	// Deleted while BRouter was calculating. Without this, a new line would
	// be created which no route refers to.
	if (!route) {
		return {};
	}
	const { line_id } = route;

	// Ensure the system "routing" tag exists (find or create).
	const routingTagId = await ensureTagByLabel('routing');

	let finalLineId: number | undefined;
	let isNew = false;

	if (segmentsEmpty && line_id) {
		// Truncate geometry: duplicate the first point with a slightly
		// different offset. A line with two nearly-identical points is
		// recognized by pointsCoordsAreOverlapping and auto-deleted when
		// the user exits routing mode (see setIsRouting cleanup).
		//
		// Edge case: if the line has zero points (empty geometry),
		// PointN(geometry, 1) returns NULL → parseSerialized returns
		// undefined → no UPDATE is issued. The line survives with its
		// old geometry. The cleanup in setIsRouting(false) catches this
		// via the points.length < 2 check, so it's not a leak.
		await updateLine(
			line_id,
			{},
			{
				truncateGeometry: true,
			}
		); // ... invalidation handled by outer function after return.
		finalLineId = line_id;
	} else if (!segmentsEmpty) {
		const coords = aggregateSegmentsToCoords(segments);
		const lineStringFeature = lineString(coords);

		if (line_id) {
			// Update line with new positions.
			await updateLine(line_id, {
				lineStringFeature,
			}); // ... invalidation handled by outer function after return.
			finalLineId = line_id;
		} else {
			// Create line and update route with line_id.
			const insertedLines = await createLines([
				{
					lineStringFeature,
				},
			]); // ... invalidation handled by outer function after return.
			if (!insertedLines?.length) {
				return {};
			}
			await updateRoute(routeId, { line_id: insertedLines[0].id });
			finalLineId = insertedLines[0].id;
			isNew = true;
		}
	}

	// Attach the routing tag (idempotent — lineAddTag checks for existing relation).
	if (routingTagId && finalLineId) {
		await lineAddTag(finalLineId, routingTagId, { skipSystemGuard: true });
		invalidateTagsTable(queryClient);
	}

	return {
		lineId: finalLineId,
		isNew,
	};
};

export const onSetDbPath = (): AppThunk => {
	return (dispatch) => {
		dispatch(routingSlice.actions.setIsRouting(false));
	};
};
