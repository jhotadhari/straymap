/**
 * External dependencies
 */
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { get } from 'lodash-es';
import { useMap } from 'react-native-mapsforge-vtm';

/**
 * Internal dependencies
 */
import { useAppSelector } from '../../../store/hooks';
import {
	selectGnssPosition,
	selectIsCenterActive,
	selectIsCenterPaused,
	selectRecenterDelaySec,
} from '../selectors';
import { selectMeasureActive } from '../../measure/selectors';
import { selectMovedPointId } from '../../routing/selectors';
import { selectMapUpdateInterval, selectUnitPrefs } from '../../general/selectors';
import { AppContext, MapContext } from '../../../Context';
import { useIsAppActive } from '../../../lib/appActive';
import { useMapEventInterval } from '../../dashboard/hooks/useMapEventInterval';
import {
	bearingBetween,
	formatBearing,
	formatDistance,
	haversineDistance,
} from '../../../lib/formatting';

export type GnssCenterMode = 'off' | 'centered' | 'pannedAway' | 'returning';

/** Max distance (m) between map center and GNSS position to count as centered. */
const CENTER_EPS_M = 2;
/** Chase-cam animation duration while following the moving GNSS position. */
const CHASE_DURATION_MS = 0;
/** Re-centering flight duration after the panned-away timer fires. */
const RETURN_DURATION_MS = 600;
/** Catch-up jump when the app returns to the foreground — no animation. */
const RESUME_DURATION_MS = 0;
/**
 * Pan-detection settle window after a flyTo resolves. The flight clears
 * flightSeqRef the instant flyTo's promise resolves, but
 * currentMapEventRef.center only refreshes on the next onMapUpdate tick
 * (every mapUpdateInterval ms). For one poll the center therefore still
 * holds the pre-flight position, which — against a new fix — reads as a
 * pan and flickers the connection line+label (centered→pannedAway→centered
 * per fix). Suppressing detection for this window swallows the lag; a real
 * user pan easily outlasts it. The window is two update intervals (the
 * event and the poll), and never shorter than this.
 */
const CENTER_SETTLE_MIN_MS = 300;

/**
 * Center-mode state machine:
 *
 * - centered:   map center sits on the GNSS position; each new fix flies
 *               the map to the new position (chase-cam).
 * - pannedAway: the user panned away; a stillness timer
 *               (recenterDelaySec) counts down, reset by further movement.
 * - returning:  the timer fired and the map is flying back.
 *
 * Only movement not caused by the hook's own flyTo calls counts as a user
 * pan (flightSeqRef suppresses detection while an animation runs).
 */
export function useGnssCenterMode(): {
	mode: GnssCenterMode;
	labelText: string | null;
} {
	const isCenterActive = useAppSelector(selectIsCenterActive);
	const gnssPosition = useAppSelector(selectGnssPosition);
	const recenterDelaySec = useAppSelector(selectRecenterDelaySec);
	const measureActive = useAppSelector(selectMeasureActive);
	const movedPointId = useAppSelector(selectMovedPointId);
	const isPaused = useAppSelector(selectIsCenterPaused);
	const unitPrefs = useAppSelector(selectUnitPrefs);
	const mapUpdateInterval = useAppSelector(selectMapUpdateInterval);

	// Interactions that suspend center-mode map movement while active —
	// measure-distance measurements and waypoint moves (move point /
	// cut segment), and a camera flight. While any is active the map is fully user-owned:
	// no return jump, no chase-cam follow, no enable flight.
	const centerBlocks = [
		{ key: 'measure', active: measureActive },
		{ key: 'pointMove', active: movedPointId !== null },
		{ key: 'flight', active: isPaused },
	];
	const anyBlockActive = centerBlocks.some((block) => block.active);

	const { mapViewNativeNodeHandle } = useContext(AppContext);
	const { currentMapEventRef } = useContext(MapContext);

	const { flyTo } = useMap(mapViewNativeNodeHandle);

	const [mode, setMode] = useState<GnssCenterMode>('off');
	const [labelText, setLabelText] = useState<string | null>(null);

	// Refs keep the interval callback and timeouts fresh without
	// re-registering them on every state change.
	const isCenterActiveRef = useRef(isCenterActive);
	isCenterActiveRef.current = isCenterActive;
	const gnssPositionRef = useRef(gnssPosition);
	gnssPositionRef.current = gnssPosition;
	const recenterDelaySecRef = useRef(recenterDelaySec);
	recenterDelaySecRef.current = recenterDelaySec;
	const centerBlocksRef = useRef(centerBlocks);
	centerBlocksRef.current = centerBlocks;
	const unitPrefsRef = useRef(unitPrefs);
	unitPrefsRef.current = unitPrefs;
	const mapUpdateIntervalRef = useRef(mapUpdateInterval);
	mapUpdateIntervalRef.current = mapUpdateInterval;
	const modeRef = useRef(mode);
	modeRef.current = mode;
	// While the app is backgrounded (screen off, recording keeps JS alive)
	// nobody sees the map: panning it on every fix only loads tiles /
	// labels / hillshading and refills the caches the background prune
	// just shrank. So no flights happen then; one jump catches up on resume.
	const isAppActive = useIsAppActive();
	const isAppActiveRef = useRef(isAppActive);
	isAppActiveRef.current = isAppActive;
	const wasAppActiveRef = useRef(isAppActive);

	// In-flight sequence counter: > 0 while any own flyTo animation runs.
	// A counter (not a boolean) survives overlapping flights — only the
	// awaiter of the newest flight clears it.
	const flightSeqRef = useRef(0);
	// Epoch ms until which pan detection is suppressed after a flight, to
	// cover the onMapUpdate lag that still reports the pre-flight center.
	const settleUntilRef = useRef(0);
	const returnTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const lastCenterRef = useRef<[number, number] | null>(null);
	const pendingReturnRef = useRef(false);

	const clearReturnTimer = useCallback(() => {
		if (returnTimerRef.current !== null) {
			clearTimeout(returnTimerRef.current);
			returnTimerRef.current = null;
		}
	}, []);

	useEffect(() => clearReturnTimer, [clearReturnTimer]);

	const flyToGnss = useCallback(
		async (duration: number): Promise<void> => {
			if (!mapViewNativeNodeHandle) {
				return;
			}
			const gnss = gnssPositionRef.current;
			if (!gnss) {
				return;
			}
			flightSeqRef.current += 1;
			const seq = flightSeqRef.current;
			try {
				await flyTo({ center: [gnss.lng, gnss.lat] }, { duration });
			} catch {
				// A user gesture cancels the animation — the poll below
				// then treats the resulting offset as a pan.
			}
			if (flightSeqRef.current === seq) {
				flightSeqRef.current = 0;
				// Start the settle window: the next onMapUpdate tick still
				// reports the pre-flight center, so don't treat that as a pan.
				settleUntilRef.current =
					Date.now() +
					Math.max(CENTER_SETTLE_MIN_MS, 2 * mapUpdateIntervalRef.current);
			}
		},
		[flyTo, mapViewNativeNodeHandle]
	);

	const armReturnTimer = useCallback(() => {
		clearReturnTimer();
		returnTimerRef.current = setTimeout(() => {
			returnTimerRef.current = null;
			// While an interaction (measure-distance measurement, waypoint
			// move) is active the map must not jump back to the GNSS
			// position — stay panned away; the interaction-end effect
			// re-arms the countdown.
			if (centerBlocksRef.current.some((block) => block.active)) {
				return;
			}
			const gnss = gnssPositionRef.current;
			if (!gnss || !isAppActiveRef.current) {
				// No fix right now — fly back as soon as the next fix arrives.
				// Backgrounded — no flight; the resume jump in the chase
				// effect resolves the pending return.
				pendingReturnRef.current = true;
				return;
			}
			setMode('returning');
			flyToGnss(RETURN_DURATION_MS);
		}, recenterDelaySecRef.current * 1000);
	}, [clearReturnTimer, flyToGnss]);

	// Toggle changes: off → cleanup, on → assume centered and fly to the
	// current fix (or wait for the first fix to arrive).
	useEffect(() => {
		if (!isCenterActive) {
			clearReturnTimer();
			pendingReturnRef.current = false;
			flightSeqRef.current = 0;
			lastCenterRef.current = null;
			setMode('off');
			setLabelText(null);
			return;
		}
		setMode('centered');
		// An active interaction owns the map — also suppress the initial
		// flight; the poll below handles the mode transition.
		// Backgrounded: skip too — the resume jump covers it.
		if (!centerBlocksRef.current.some((block) => block.active) && isAppActiveRef.current) {
			flyToGnss(CHASE_DURATION_MS);
		}
	}, [
		isCenterActive,
		clearReturnTimer,
		flyToGnss,
	]);

	// Chase-cam: follow each new fix while centered. Also covers the
	// initial flight when enabling without a fix, and the pending return
	// when the timer fired while no fix was available. While an
	// interaction is active every flight is suppressed — the map stays
	// fully user-controlled until it ends.
	//
	// Also the catch-up when the app returns to the foreground (re-runs via
	// isAppActive): a single instant jump to the latest fix, no animation.
	useEffect(() => {
		const resumed = !wasAppActiveRef.current && isAppActive;
		wasAppActiveRef.current = isAppActive;
		if (!isAppActive) {
			return;
		}
		if (!isCenterActive || !gnssPosition) {
			return;
		}
		if (centerBlocksRef.current.some((block) => block.active)) {
			return;
		}
		const currentMode = modeRef.current;
		if (currentMode === 'off') {
			setMode('centered');
			flyToGnss(CHASE_DURATION_MS);
			return;
		}
		if (currentMode === 'centered') {
			const center = currentMapEventRef.current?.center;
			const alreadyThere =
				center &&
				haversineDistance([center[0], center[1]], [gnssPosition.lng, gnssPosition.lat]) <
					CENTER_EPS_M;
			if (!alreadyThere) {
				flyToGnss(resumed ? RESUME_DURATION_MS : CHASE_DURATION_MS);
			}
			return;
		}
		if (currentMode === 'pannedAway' && pendingReturnRef.current) {
			pendingReturnRef.current = false;
			clearReturnTimer();
			if (resumed) {
				// The countdown elapsed while backgrounded: nobody saw the
				// map, so jump instead of animating a return flight.
				setMode('centered');
				flyToGnss(RESUME_DURATION_MS);
				return;
			}
			setMode('returning');
			flyToGnss(RETURN_DURATION_MS);
			return;
		}
		if (currentMode === 'returning' && resumed) {
			// Backgrounded mid-return: the poll was paused, so mode never
			// settled. Land on the latest fix instantly.
			setMode('centered');
			flyToGnss(RESUME_DURATION_MS);
		}
	}, [
		isCenterActive,
		isAppActive,
		gnssPosition,
		currentMapEventRef,
		clearReturnTimer,
		flyToGnss,
	]);

	// While an interaction is active the map stays where the user panned
	// it; when the last interaction ends, resume the normal re-center
	// countdown if the map is still panned away.
	const wasAnyBlockActiveRef = useRef(anyBlockActive);
	useEffect(() => {
		const was = wasAnyBlockActiveRef.current;
		wasAnyBlockActiveRef.current = anyBlockActive;
		if (
			was &&
			!anyBlockActive &&
			isCenterActiveRef.current &&
			modeRef.current === 'pannedAway'
		) {
			// A return which was due before is due after the delay again.
			pendingReturnRef.current = false;
			armReturnTimer();
		}
	}, [anyBlockActive, armReturnTimer]);

	// Pan/return detection at the configured map-update interval.
	useMapEventInterval((event) => {
		// Backgrounded: the map center is stale (we stopped following the
		// fixes), so comparing it with the GNSS position would mis-detect
		// a pan.
		if (!isCenterActiveRef.current || !isAppActiveRef.current || flightSeqRef.current > 0) {
			return;
		}
		// Within the post-flight settle window the reported center is still
		// the pre-flight one; skip so the chase doesn't mis-read it as a pan.
		if (Date.now() < settleUntilRef.current) {
			return;
		}
		const gnss = gnssPositionRef.current;
		const center = event?.center;
		if (!gnss || !center || center.length < 2) {
			return;
		}

		const dist = haversineDistance([center[0], center[1]], [gnss.lng, gnss.lat]);
		const centered = dist < CENTER_EPS_M;
		const currentMode = modeRef.current;

		const last = lastCenterRef.current;
		const centerMoved =
			!last || Math.abs(last[0] - center[0]) > 1e-7 || Math.abs(last[1] - center[1]) > 1e-7;
		lastCenterRef.current = [center[0], center[1]];

		if (currentMode === 'centered') {
			if (!centered) {
				setMode('pannedAway');
				armReturnTimer();
			}
			return;
		}
		if (currentMode === 'pannedAway') {
			if (centered) {
				clearReturnTimer();
				setMode('centered');
			} else if (centerMoved) {
				// Keep browsing — reset the countdown.
				armReturnTimer();
			}
		} else if (currentMode === 'returning') {
			if (centered) {
				setMode('centered');
			} else {
				// The return flight was interrupted (or landed off target).
				setMode('pannedAway');
				armReturnTimer();
			}
		}

		if (!centered && (modeRef.current === 'pannedAway' || modeRef.current === 'returning')) {
			const text = `${formatDistance(dist, get(unitPrefsRef.current, ['distance']))}\n${formatBearing(bearingBetween(gnss, [center[0], center[1]]))}`;
			setLabelText((prev) => (prev === text ? prev : text));
		}
	});

	// Clear the label outside panned-away/returning.
	useEffect(() => {
		if (mode === 'off' || mode === 'centered') {
			setLabelText((prev) => (prev === null ? prev : null));
		}
	}, [mode]);

	// While paused nothing is shown either, it would be in the video. The
	// state above goes on, so the usual countdown starts when the pause ends.
	return isPaused ? { mode: 'off', labelText: null } : { mode, labelText };
}

export default useGnssCenterMode;
