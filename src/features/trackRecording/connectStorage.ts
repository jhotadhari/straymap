/**
 * External dependencies
 */
import { isAnyOf } from '@reduxjs/toolkit';
import DefaultPreference from 'react-native-default-preference';
import { get, isEqual, set } from 'lodash-es';
import type { GnssPosition } from 'react-native-mapsforge-vtm';

/**
 * Internal dependencies
 */
import {
	TrackRecordingSettings,
	TrackRecordingState,
	initialSettings,
	setIsRecordingAction,
	setActiveTrackId,
	setActiveLineId,
	setLastRecordedLineId,
	setMinDistance,
	setMinTime,
	setMinPrecision,
	setLineWidth,
	setInitialized,
	setLastWrittenPosition,
	setLastWrittenTime,
	setLastWrittenMeta,
	setRecordingStartTime,
	setResumePending,
	setResumePromptPending,
	setUseDemAltitude,
	setPausedLineId,
	setRecordedDistanceM,
	addRecordedDistanceM,
	stopRecording,
	writeGnssPosition,
} from './slice';
// GNSS positions come from the native GnssModule (application-scoped)
// as device events — the controller in gnss/gnssModuleController.ts
// forwards them to this listener and the gnss slice.
// The listener below watches writeGnssPosition to append points to the active line.
import { startAppListening } from '../../store/listenerMiddleware';
import { selectInitialized } from './selectors';
import { AppDispatch, AppStore, RootState } from '../../store/store';
import { logError } from '../../lib/utils';
import { appendPointToLine, createTrack } from './db/actionsTrack';
import { insertTrackPoint, insertTrackPoints } from './db/actionsTrackPoints';
import { createNextRecordingPart, queryRecordingPart } from './db/recordingParts';
import { LINE_MAX_POINTS } from '../lines/utils/limitPoints';
import { selectDateTimeFormat } from '../general/selectors';
import dayjs from '../../lib/dayjs';
import { TrackPointInput, TrackPointMeta } from './types';
import { createLines } from '../lines/db/actionsLine';
import { ensureTagByLabel } from '../lines/db/actionsTag';
import { setLineColor, setLineRamp, setLineSelected, setSelected } from '../lines/slice';
import { setIsActive } from '../gnss/slice';
import { startRecordingTask, stopRecordingTask } from './backgroundTask';
import { createDeferredRefresh, deriveSpeedMps, segmentLengthM, toTrackCoord } from './utils';
import { haversineLineLength } from '../../lib/formatting';
import { isAppActive, subscribeAppActive } from '../../lib/appActive';
import {
	invalidateLineTrackPointsQueries,
	invalidateTrackSummaryQueries,
	queryLastRecordedLine,
	queryLinePointCount,
} from './db/queryFns';
import { setActiveKey } from '../bottomDrawer/slice';
import { getChartSourceKey } from '../chart/types';
import { selectFollowingLineId } from '../lineFollow/selectors';
import {
	invalidateLineGeomQueries,
	invalidateLineGeomQueriesForLine,
	invalidateLinesQueries,
	queryLineGeom,
} from '../lines/db/queryFns';
import { dbConnection } from '../dbLoader/DBConnection';

const settingsKey = 'trackRecordingSettings';

/**
 * Seed the drawer's "last recording" pointer from the DB — used once
 * for legacy installs whose persisted settings predate the field. Never
 * runs when the key is present in storage (including an explicit null),
 * so a deliberate delete isn't undone by re-seeding on restart.
 */
const seedLastRecordedLineId = (store: AppStore) => {
	if (!dbConnection?.drizzle) {
		return;
	}
	queryLastRecordedLine()
		.then((id) => store.dispatch(setLastRecordedLineId(id)))
		.catch((err) => logError('trackRecording/seedLastRecordedLineId', err));
};

/**
 * Load settings from DefaultPreference and dispatch to the store.
 */
export const initializeFromStorage = (store: AppStore) => {
	if (selectInitialized(store.getState())) {
		return;
	}
	DefaultPreference.get(settingsKey)
		.then((newSettingsStr) => {
			if (newSettingsStr) {
				const newSettings = JSON.parse(newSettingsStr) as Partial<TrackRecordingState>;
				if (typeof newSettings.isRecording === 'boolean') {
					// Only restore if the DB connection is ready and the
					// referenced line still exists.  Otherwise a stale
					// recording flag will trigger cascading write failures.
					if (
						newSettings.isRecording &&
						dbConnection?.drizzle &&
						typeof newSettings.activeLineId === 'number'
					) {
						// The app was killed while recording was active —
						// show the resume prompt (ResumeRecordingPrompt
						// overlay) instead of silently re-activating.
						store.dispatch(setResumePromptPending(true));
					} else if (!newSettings.isRecording) {
						store.dispatch(setIsRecordingAction(newSettings.isRecording));
					}
				}
				// Killed while a confirmed resume was waiting for its
				// first GNSS fix — prompt again.
				if (newSettings.resumePending === true) {
					store.dispatch(setResumePromptPending(true));
				}
				if (typeof newSettings.useDemAltitude === 'boolean') {
					store.dispatch(setUseDemAltitude(newSettings.useDemAltitude));
				}
				if (typeof newSettings.activeTrackId === 'number') {
					store.dispatch(setActiveTrackId(newSettings.activeTrackId));
				}
				if (typeof newSettings.activeLineId === 'number') {
					store.dispatch(setActiveLineId(newSettings.activeLineId));
				}
				if (typeof newSettings.minDistance === 'number') {
					store.dispatch(setMinDistance(newSettings.minDistance));
				}
				if (typeof newSettings.minTime === 'number') {
					store.dispatch(setMinTime(newSettings.minTime));
				}
				if (typeof newSettings.minPrecision === 'number') {
					store.dispatch(setMinPrecision(newSettings.minPrecision));
				}
				if (typeof newSettings.lineWidth === 'number') {
					store.dispatch(setLineWidth(newSettings.lineWidth));
				}
				if (typeof newSettings.recordingStartTime === 'number') {
					store.dispatch(setRecordingStartTime(newSettings.recordingStartTime));
				}
				// Restore the drawer's "last recording" pointer. The key
				// is always persisted (even when null), so a stored null
				// means "deliberately cleared" — never re-seed. Only
				// legacy settings (pre-field) seed from the DB.
				if (Object.prototype.hasOwnProperty.call(newSettings, 'lastRecordedLineId')) {
					store.dispatch(
						setLastRecordedLineId(
							typeof newSettings.lastRecordedLineId === 'number'
								? newSettings.lastRecordedLineId
								: null
						)
					);
				} else {
					seedLastRecordedLineId(store);
				}
			}
			store.dispatch(setInitialized(true));
		})
		.catch((err) => logError('trackRecording/connectStorage', err));
};

/**
 * Persist settings that differ from initialSettings to DefaultPreference.
 */
export const saveToStorage = (state: TrackRecordingState, _actionType: string) => {
	if (!state.initialized) {
		return;
	}
	const settingsToSave: Partial<TrackRecordingSettings> = {};
	Object.keys(initialSettings).forEach((key) => {
		const valueToSave = get(state, key);
		const shouldSave = !isEqual(valueToSave, get(initialSettings, key));
		if (shouldSave) {
			set(settingsToSave, key, valueToSave);
		}
	});
	// Always persist the last-recorded pointer — including null, which
	// marks a deliberate delete (see initializeFromStorage). The loop
	// above skips null because it matches the initial value.
	set(settingsToSave, 'lastRecordedLineId', get(state, 'lastRecordedLineId') ?? null);
	return DefaultPreference.set(settingsKey, JSON.stringify(settingsToSave));
};

/**
 * Listener 1: Persist settings on change.
 */
startAppListening({
	matcher: isAnyOf(
		setIsRecordingAction,
		setActiveTrackId,
		setActiveLineId,
		setLastRecordedLineId,
		setMinDistance,
		setMinTime,
		setMinPrecision,
		setLineWidth,
		setRecordingStartTime,
		setResumePending,
		setUseDemAltitude
	),
	effect: async (action, listenerApi) => {
		try {
			await saveToStorage(listenerApi.getState().trackRecording, action.type);
		} catch (err) {
			logError('saveToStorage', err);
		}
	},
});

/**
 * Listener 2: GNSS filter write-back.
 * Watches writeGnssPosition (dispatched from the native onGnssPosition
 * callback on MapContainer).  Filtering (distance, time, accuracy) and
 * altitude resolution are handled natively — this listener only writes
 * to the DB.
 *
 * Each qualifying fix writes two things: the geometry append (critical
 * path, ST_AddPoint) and — best-effort — a track_points metadata row
 * (fix timestamp, derived segment speed, accuracy, bearing, raw GNSS
 * altitude and its provenance).  Geometry first: a crash between the
 * two writes leaves a tolerated trailing gap in the metadata table,
 * never a misalignment (point_index is anchored to the geometry).
 *
 * Lazy line creation: a single-point LineString is invalid GeoJSON
 * (SpatiaLite's GeomFromGeoJSON rejects it), so the first position is
 * buffered and the track line is created from the first two positions.
 *
 * Writes are serialized through a promise chain: the creation branch
 * awaits several DB round-trips, and two positions arriving inside that
 * window must not both spawn a line (duplicate orphaned tracks).
 */
let writeChain: Promise<void> = Promise.resolve();

// Geometry-anchored index of the next appended point (0-based, matching
// lines.geometry coordinates).  Seeded once per active line via
// ST_NPoints.  Advances with the geometry (even when a metadata insert
// fails), so track_points can only ever be behind the geometry, never
// misaligned with it.
let nextPointIndex: number | null = null;
let seededLineId: number | null = null;
// Set when the ST_NPoints seed query fails — disables metadata writes
// for the rest of the session instead of re-querying per fix.
let seedingFailed = false;

// Incremental recorded distance (Redux `recordedDistanceM`): the line the
// running total belongs to and the last coordinate actually appended to
// its geometry (the segment start for the next append — the geometry, not
// lastWrittenPosition, is the anchor, so a failed append can't drift the
// total and a continued/resumed line starts from its real last point).
// Reset whenever recording stops, so a later continue re-seeds from the
// (possibly edited) stored geometry.
let distanceLineId: number | null = null;
let lastAppendedCoord: ArrayLike<number> | null = null;

/**
 * Per-append react-query refresh (growing line, stats, chart) — executed
 * right away while the app is visible, deferred to the next foreground
 * transition while backgrounded.  DB writes and the Redux distance are
 * never deferred.
 *
 * Why only these three families (no `lineGeomsBatch`): the actively
 * recorded line is a system line rendered by TrackRecordingMapView from
 * ['lineGeom', id]; LinesMapView's batch is not refetched per append, so
 * no `lines:load` busy key (global LoadingBar) toggles from the append
 * path.  Consequence: useLineIdUnderCenter (shares the batch) may lag
 * for the recording line until the batch loads something again.
 * ['lineTrackPoints', …] is narrowed to the active line.
 */
const deferredAppendRefresh = createDeferredRefresh(isAppActive);

const flushAppendRefresh = (lineId: number) => {
	const queryClient = dbConnection?.queryClient;
	if (!queryClient) {
		return;
	}
	invalidateLineGeomQueriesForLine(queryClient, lineId);
	invalidateLineTrackPointsQueries(queryClient, lineId);
	// The chart/follow consumers read the simplified `linePathCoords`
	// query — keep it live too so the tracking chart grows per append.
	queryClient.invalidateQueries({ queryKey: ['linePathCoords', lineId] });
};

// Back in the foreground: catch up once for the line that grew meanwhile.
subscribeAppActive((active) => {
	if (active) {
		deferredAppendRefresh.flushPending(flushAppendRefresh);
	}
});

/**
 * Seed the running distance (and the segment anchor) from the line's
 * stored geometry — one O(n) pass per recording session / active line.
 */
const seedRecordedDistance = async (
	lineId: number,
	dispatch: (action: any) => void
): Promise<void> => {
	distanceLineId = lineId;
	lastAppendedCoord = null;
	try {
		const line = await queryLineGeom({ queryKey: ['lineGeom', lineId] });
		const coords = line?.geometry?.coordinates;
		if (coords?.length) {
			lastAppendedCoord = coords[coords.length - 1];
			const earlier = await queryRecordingPart(lineId);
			dispatch(
				setRecordedDistanceM((earlier?.before.distanceM ?? 0) + haversineLineLength(coords))
			);
		} else {
			dispatch(setRecordedDistanceM(0));
		}
	} catch (err) {
		// Distance stays unavailable (the badge falls back to its text);
		// recording itself is unaffected.
		dispatch(setRecordedDistanceM(null));
		logError('trackRecording/seedRecordedDistance', err);
	}
};

const toMeta = (payload: GnssPosition): TrackPointMeta => ({
	timestamp: payload.timestamp,
	gnssAltitude: payload.gnssAltitude,
	elevationSource: payload.elevationSource,
	accuracy: payload.accuracy,
	bearing: payload.bearing,
});

const toTrackPointInput = (
	trackId: number,
	lineId: number,
	pointIndex: number,
	meta: TrackPointMeta,
	speed: number | null
): TrackPointInput => ({
	track_id: trackId,
	line_id: lineId,
	point_index: pointIndex,
	timestamp: meta.timestamp,
	gnss_altitude: meta.gnssAltitude,
	elevation_source: meta.elevationSource,
	accuracy: meta.accuracy,
	bearing: meta.bearing,
	speed,
});

/** Defensive fallback when a buffered fix has no captured metadata (the
 * listener always buffers position and meta together, so this only ever
 * guards against a future refactor dropping one without the other). */
const toFallbackMeta = (): TrackPointMeta => ({
	timestamp: Date.now(),
	gnssAltitude: null,
	elevationSource: 'none',
	accuracy: 0,
	bearing: -1,
});

/**
 * The line of the recording is full: go on in a new part, which starts where
 * the full one ends.  On an error the fix is dropped and the next one tries
 * again, the full line never grows.
 */
const continueInNewPart = async (
	fullLineId: number,
	coord: [
		number,
		number,
		number,
	],
	meta: TrackPointMeta,
	speed: number | null,
	listenerApi: {
		dispatch: (action: any) => void;
		getState: () => { trackRecording: TrackRecordingState };
	}
) => {
	const dispatch = listenerApi.dispatch as AppDispatch;
	const getState = listenerApi.getState as () => RootState;
	const { minDistance, minTime, minPrecision } = getState().trackRecording;

	let next: Awaited<ReturnType<typeof createNextRecordingPart>>;
	try {
		next = await createNextRecordingPart({
			lineId: fullLineId,
			coord,
			point: {
				timestamp: meta.timestamp,
				gnss_altitude: meta.gnssAltitude,
				elevation_source: meta.elevationSource,
				accuracy: meta.accuracy,
				bearing: meta.bearing,
				speed,
			},
			settings: { minDistance, minTime, minPrecision },
			formatDate: (date) => dayjs(date).format(selectDateTimeFormat(getState())),
		});
	} catch (err) {
		logError('trackRecording/createNextRecordingPart', err);
		return;
	}

	const queryClient = dbConnection?.queryClient;
	// Known at once, so the statistics don't show the new part alone.
	queryClient?.setQueryData(['recordingPart', next.lineId], next.recordingPart);

	const { lineColors, lineRamps } = getState().lines;
	if (lineColors[fullLineId]) {
		dispatch(setLineColor({ lineId: next.lineId, color: lineColors[fullLineId] }));
	}
	if (lineRamps[fullLineId]) {
		dispatch(setLineRamp({ lineId: next.lineId, rampKey: lineRamps[fullLineId] }));
	}
	dispatch(setLineSelected(next.lineId, true));

	// The recording may have been stopped while the part was created.
	const { activeLineId, pausedLineId, lastWrittenPosition } = getState().trackRecording;
	const segmentM = lastAppendedCoord ? segmentLengthM(lastAppendedCoord, coord) : 0;
	if (activeLineId === fullLineId) {
		nextPointIndex = 2;
		seededLineId = next.lineId;
		seedingFailed = false;
		distanceLineId = next.lineId;
		lastAppendedCoord = coord;
		dispatch(addRecordedDistanceM(segmentM));
		dispatch(setActiveTrackId(next.trackId));
		dispatch(setActiveLineId(next.lineId));
		if (lastWrittenPosition) {
			dispatch(setLastWrittenPosition(coord));
			dispatch(setLastWrittenMeta(meta));
			dispatch(setLastWrittenTime(Date.now()));
		}
	} else if (pausedLineId === fullLineId) {
		// The recording ends in the new part, "continue" goes on there.
		dispatch(addRecordedDistanceM(segmentM));
		dispatch(setPausedLineId(next.lineId));
		dispatch(setLastRecordedLineId(next.lineId));
	}

	if (queryClient) {
		invalidateLinesQueries(queryClient);
		invalidateLineGeomQueries(queryClient);
		invalidateLineTrackPointsQueries(queryClient);
		invalidateTrackSummaryQueries(queryClient);
		queryClient.invalidateQueries({ queryKey: ['linePathCoords', fullLineId] });
	}
};

const processWriteGnssPosition = async (
	action: { payload: GnssPosition },
	listenerApi: {
		dispatch: (action: any) => void;
		getState: () => { trackRecording: TrackRecordingState };
	}
) => {
	let state = listenerApi.getState();
	const trk = state.trackRecording;

	if (!trk.isRecording && !trk.resumePending) {
		return;
	}

	// Deferred resume: recording was restored from storage — only
	// re-activate on the first native position, then register the
	// foreground task that keeps it alive in the background.
	if (trk.resumePending) {
		listenerApi.dispatch(setResumePending(false));
		listenerApi.dispatch(setIsRecordingAction(true));
		listenerApi.dispatch(setIsActive(true));
		await startRecordingTask();
		state = listenerApi.getState();
	}

	if (!dbConnection?.drizzle) {
		return;
	}

	const payload = action.payload;
	const { lng, lat, altitude } = payload;
	// Always 3D — a mixed 2D/3D LineString breaks ST_AddPoint.
	const coord = toTrackCoord(lng, lat, altitude);
	const meta = toMeta(payload);

	if (!trk.activeLineId) {
		const buffered = trk.lastWrittenPosition;
		if (!buffered) {
			// First position — buffer it, create the line on the next.
			listenerApi.dispatch(setLastWrittenPosition(coord));
			listenerApi.dispatch(setLastWrittenMeta(meta));
			listenerApi.dispatch(setLastWrittenTime(Date.now()));
			return;
		}

		// Second position — create the track line from both points.
		const bufferedMeta = trk.lastWrittenMeta ?? toFallbackMeta();
		const settings = {
			minDistance: trk.minDistance,
			minTime: trk.minTime,
			minPrecision: trk.minPrecision,
		};
		const toPosition = (
			c: [
				number,
				number,
				number?,
			]
		):
			| [number, number]
			| [
					number,
					number,
					number,
			  ] => toTrackCoord(c[0], c[1], c[2]);

		let result:
			| {
					id: number;
			  }[]
			| undefined;
		try {
			// Attach the system 'recorded' tag (red) to the track line.
			let recordedTagId: number | undefined;
			try {
				recordedTagId = await ensureTagByLabel('recorded');
			} catch (err) {
				// Tagging is non-critical — recording must not die
				// over a tag failure.
				logError('trackRecording/ensureRecordedTag', err);
			}
			result = await createLines([
				{
					title: null,
					lineStringFeature: {
						type: 'Feature',
						properties: {},
						geometry: {
							type: 'LineString',
							coordinates: [toPosition(buffered), toPosition(coord)],
						},
					},
					tagIds: recordedTagId !== undefined ? [recordedTagId] : [],
				},
			]);
		} catch (err) {
			// Creation failed — keep the buffer and retry on the next
			// position.
			logError('trackRecording/createLine', err);
			return;
		}

		if (!result?.length) {
			return;
		}

		const lineId = result[0].id;

		const trackResult = await createTrack({
			line_id: lineId,
			settings,
		});

		if (!trackResult?.id) {
			// Clean up the orphaned line — createTrack failed after
			// createLines committed. TODO: add deleteLine call once a
			// non-throwing version is available.
			return;
		}

		const trackId = trackResult.id;

		// Persist metadata for the two creation points.  Best-effort —
		// geometry is the critical path; a failure leaves a gap that a
		// later task can backfill from the remaining data.
		try {
			await insertTrackPoints([
				toTrackPointInput(trackId, lineId, 0, bufferedMeta, null),
				toTrackPointInput(
					trackId,
					lineId,
					1,
					meta,
					deriveSpeedMps(
						{
							lng: buffered[0],
							lat: buffered[1],
							timestamp: bufferedMeta.timestamp,
						},
						{ lng, lat, timestamp: meta.timestamp }
					)
				),
			]);
		} catch (err) {
			logError('trackRecording/insertTrackPoints', err);
		}
		nextPointIndex = 2;
		seededLineId = lineId;
		// Lazy creation: the distance is the segment of the first two fixes.
		distanceLineId = lineId;
		lastAppendedCoord = coord;
		listenerApi.dispatch(setRecordedDistanceM(segmentLengthM(buffered, coord)));

		listenerApi.dispatch(setActiveTrackId(trackId));
		listenerApi.dispatch(setActiveLineId(lineId));
		// Auto-select the line so it appears in the drawer list.
		listenerApi.dispatch(setLineSelected(lineId, true));
		listenerApi.dispatch(setLastWrittenPosition(coord));
		listenerApi.dispatch(setLastWrittenMeta(meta));
		listenerApi.dispatch(setLastWrittenTime(Date.now()));

		// Refresh line caches so the new line shows up immediately.
		const queryClient = dbConnection?.queryClient;
		if (queryClient) {
			invalidateLinesQueries(queryClient);
			invalidateLineGeomQueries(queryClient);
			invalidateLineTrackPointsQueries(queryClient);
		}
		return;
	}

	// Seed the point index once per active line — new, continued and
	// resumed sessions all funnel through here.  The geometry is the
	// anchor: the next appended coordinate lands at ST_NPoints,
	// regardless of whether track_points has trailing gaps.
	if (seededLineId !== trk.activeLineId) {
		// Different line than the cached index — re-seed from its
		// geometry.
		nextPointIndex = null;
		seedingFailed = false;
	}
	if (nextPointIndex == null && !seedingFailed) {
		const seeded = await queryLinePointCount(trk.activeLineId);
		if (seeded == null) {
			// Metadata writes stay disabled for this session — geometry
			// recording is unaffected.
			seedingFailed = true;
			logError('trackRecording/seedPointIndex', new Error('ST_NPoints returned no count'));
		}
		nextPointIndex = seeded;
	}
	seededLineId = trk.activeLineId;

	// Seed the running distance once per active line — BEFORE the append,
	// so the stored geometry doesn't yet contain this fix.
	if (distanceLineId !== trk.activeLineId) {
		await seedRecordedDistance(trk.activeLineId, listenerApi.dispatch);
	}

	// Snapshot the previous point (from the state captured at event
	// time, before this write updates it) for speed derivation.
	const prevMeta = trk.lastWrittenMeta;
	const prevPosition = trk.lastWrittenPosition;

	const speed =
		prevMeta && prevPosition
			? deriveSpeedMps(
					{
						lng: prevPosition[0],
						lat: prevPosition[1],
						timestamp: prevMeta.timestamp,
					},
					{ lng, lat, timestamp: meta.timestamp }
				)
			: null;

	// A line holds a limited number of points.
	const pointCount = nextPointIndex ?? (await queryLinePointCount(trk.activeLineId));
	if (pointCount != null && pointCount >= LINE_MAX_POINTS) {
		await continueInNewPart(trk.activeLineId, coord, meta, speed, listenerApi);
		return;
	}
	// Stopping resets the index while this fix is being written.
	const pointIndex = nextPointIndex;

	// Update state so other UI can track the last-written position.
	listenerApi.dispatch(setLastWrittenPosition(coord));
	listenerApi.dispatch(setLastWrittenMeta(meta));
	listenerApi.dispatch(setLastWrittenTime(Date.now()));

	try {
		await appendPointToLine(trk.activeLineId, coord);
	} catch (err) {
		logError('trackRecording/appendPoint', err);
		return;
	}

	// Incremental distance: only the new segment (O(1)), never a rescan.
	if (lastAppendedCoord) {
		listenerApi.dispatch(addRecordedDistanceM(segmentLengthM(lastAppendedCoord, coord)));
	}
	lastAppendedCoord = coord;

	// Metadata write is best-effort and strictly after the geometry
	// append.  The index advances with the geometry (even when the
	// insert is skipped — e.g. the track id is still resolving during a
	// continueRecording — or fails), so the table can only ever trail
	// the geometry, never misalign with it.
	if (pointIndex != null && trk.activeTrackId != null) {
		try {
			await insertTrackPoint(
				toTrackPointInput(trk.activeTrackId, trk.activeLineId, pointIndex, meta, speed)
			);
		} catch (err) {
			logError('trackRecording/insertTrackPoint', err);
		}
	}
	if (nextPointIndex != null) {
		nextPointIndex += 1;
	}

	// The geometry changed — refetch so the map line, point count and
	// stats grow live (React Query staleTime is Infinity).  Skipped while
	// the app is backgrounded (remembered, flushed once on foreground);
	// see deferredAppendRefresh for the query families and rationale.
	deferredAppendRefresh.request(trk.activeLineId, flushAppendRefresh);
};

startAppListening({
	actionCreator: writeGnssPosition,
	effect: (action, listenerApi) => {
		writeChain = writeChain
			.catch((err) => logError('trackRecording/writeChain', err))
			.then(() => processWriteGnssPosition(action, listenerApi));
	},
});

/**
 * Listener 3: GNSS switched off stops the recording.  Stop and pause
 * are the same — any recorded line can be continued later.  A pending
 * restore-resume is cancelled as well (no GNSS, no recording).
 */
startAppListening({
	actionCreator: setIsActive,
	effect: (action, listenerApi) => {
		if (action.payload) {
			return;
		}
		const trk = listenerApi.getState().trackRecording;
		if (trk.isRecording) {
			listenerApi.dispatch(stopRecording());
		}
		if (trk.resumePending) {
			listenerApi.dispatch(setResumePending(false));
		}
		// Unconditionally remove the recording foreground task.  Without
		// this, a task registered while resumePending (confirmRecordingResume,
		// before the first GNSS fix) survives GNSS being switched off and
		// the notification lingers.  Idempotent — no-op when no task is
		// registered (stopRecording already unregisters when isRecording).
		stopRecordingTask();
	},
});

/**
 * Listener 4: recording stopped — refresh line caches so list stats and
 * geometry reflect the final state (appends only invalidated lineGeom
 * while recording).
 */
startAppListening({
	actionCreator: setIsRecordingAction,
	effect: (action, _listenerApi) => {
		if (action.payload) {
			return;
		}
		// Session over: drop the deferred per-append refresh (the full
		// invalidation below covers it) and the distance anchors, so a
		// later continue re-seeds from the stored geometry.  The Redux
		// `recordedDistanceM` itself stays readable for the paused state.
		deferredAppendRefresh.discard();
		distanceLineId = null;
		lastAppendedCoord = null;
		// The line may change before it is continued.
		nextPointIndex = null;
		seededLineId = null;
		const queryClient = dbConnection?.queryClient;
		if (queryClient) {
			invalidateLinesQueries(queryClient);
			invalidateLineGeomQueries(queryClient);
			invalidateLineTrackPointsQueries(queryClient);
			invalidateTrackSummaryQueries(queryClient);
		}
	},
});

/**
 * Listener 5: auto-select the tracking line's chart when the recording
 * line comes into existence (the drawer itself stays closed). Following
 * takes priority — while a line is followed the tracking chart is added
 * but not selected.
 */
startAppListening({
	actionCreator: setActiveLineId,
	effect: (action, listenerApi) => {
		if (action.payload == null) {
			return;
		}
		if (selectFollowingLineId(listenerApi.getState()) != null) {
			return;
		}
		// When the recording goes on in a new part, the chart only follows if
		// it showed the part before.
		const previousId = listenerApi.getOriginalState().trackRecording.activeLineId;
		if (
			previousId != null &&
			listenerApi.getState().bottomDrawer.activeKey !== getChartSourceKey.line(previousId)
		) {
			return;
		}
		listenerApi.dispatch(setActiveKey(getChartSourceKey.line(action.payload)));
	},
});

/**
 * Listener 6: releasing the parked recording line ends the paused
 * recording mode.  Removing the paused line from the map (toggle, table,
 * bulk actions, delete, clear — all converge on lines/setSelected)
 * parks nothing; re-adding it renders it as a normal line.
 *
 * Removing the last recorded line from the map also releases the
 * drawer's idle "last recording" state (stats + Continue-last menu) —
 * only on an actual removal though: a legacy-seeded pointer whose line
 * simply isn't on the map must survive unrelated map toggles.
 */
startAppListening({
	actionCreator: setSelected,
	effect: (_action, listenerApi) => {
		const prevSelected = listenerApi.getOriginalState().lines.selected;
		const { pausedLineId, lastRecordedLineId } = listenerApi.getState().trackRecording;
		const { selected } = listenerApi.getState().lines;
		if (pausedLineId != null && !selected.includes(pausedLineId)) {
			listenerApi.dispatch(setPausedLineId(null));
		}
		if (
			lastRecordedLineId != null &&
			prevSelected.includes(lastRecordedLineId) &&
			!selected.includes(lastRecordedLineId)
		) {
			listenerApi.dispatch(setLastRecordedLineId(null));
		}
	},
});
