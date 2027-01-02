/**
 * The commands for tests and videos. Each is answered with one line in the log,
 * a flight with two: when it starts and when it ends.
 *
 * They move the camera, switch things for this run of the app (a flight also
 * pauses center mode), open and close pages and drawers, and read the store.
 * They never write lines, tags, points or settings, and never start or stop a
 * recording. Only exceptions: the map position, and which drawer panel is
 * selected, as the app saves those.
 */

/**
 * External dependencies
 */
import { isEqual } from 'lodash-es';

/**
 * Internal dependencies
 */
import type { AppStore } from '../store/store';
import {
	selectIsGlobeShown,
	selectIsRotationEnabled,
	selectIsSuspended,
	selectIsTerrainShown,
	selectIsTiltEnabled,
} from '../features/view3d/selectors';
import { setSessionOverrides, View3dState } from '../features/view3d/slice';
import { selectHgtDirPath } from '../features/baseMap/selectors';
import { setIsCenterPaused } from '../features/gnss/slice';
import { CameraPose, createFlightPath, FlightKey, isLngLat, parseFlightKeys } from './flightPath';
import { FLIGHTS } from './flights';
import { parseCommandLink } from './link';
import { fitAnswer, readPath, toAnswerable } from './getValue';
import { createUiCommands, UiContext } from './ui';

export const LOG_PREFIX = 'STRAYMAP-TEST ';

/** Two positions this far apart tell whether the map stands still. */
const STILL_AFTER_MS = 300;

/** How long `wait` waits when no timeout is given. */
const WAIT_TIMEOUT_MS = 20000;
const WAIT_TIMEOUT_MAX_MS = 600000;
/** How long `state` waits for the map. */
const STATE_TIMEOUT_MS = 5000;
/** How many checks in a row have to find the app ready. */
const WAIT_CHECKS = 2;

export interface CommandMap {
	jumpTo: (target: Partial<CameraPose>) => Promise<void>;
	getPosition: () => Promise<{
		center: unknown;
		zoomLevel: number;
		bearing: number;
		tilt: number;
	}>;
}

export interface CommandContext extends UiContext {
	getMap: () => CommandMap | null;
	store: Pick<AppStore, 'getState' | 'dispatch'>;
	log: (line: string) => void;
	requestFrame: (callback: (now: number) => void) => void;
	wait: (ms: number) => Promise<void>;
	/** Whether a query of the database runs. */
	getIsFetching: () => boolean;
	/** Time in ms, for the time limit of `wait`. */
	now: () => number;
	/** Calls back after that time. Returns how to cancel it. */
	setTimer: (callback: () => void, ms: number) => () => void;
}

type Params = Record<string, string>;
type Answer = (data: object) => void;
type Command = (
	params: Params,
	answer: Answer,
	/** The line in the log with this data, to measure it. */
	toLine: (data: object) => string
) => Promise<void> | void;

/** Not `in`: a command from outside must not reach what every object has. */
const hasOwn = (object: object, name: string) => Object.prototype.hasOwnProperty.call(object, name);

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

const toNumber = (params: Params, name: string) => {
	const value = params[name]?.trim() ? Number(params[name]) : NaN;
	if (!Number.isFinite(value)) {
		throw new Error(`${name} is not a number`);
	}
	return value;
};

const parseJump = (params: Params): Partial<CameraPose> => {
	const target: Partial<CameraPose> = {};
	if ('lng' in params || 'lat' in params) {
		const lng = toNumber(params, 'lng');
		const lat = toNumber(params, 'lat');
		if (!isLngLat(lng, lat)) {
			throw new Error('the position is not on the map');
		}
		target.center = [lng, lat];
	}
	if ('zoom' in params) {
		target.zoomLevel = toNumber(params, 'zoom');
	}
	if ('bearing' in params) {
		target.bearing = toNumber(params, 'bearing');
	}
	if ('tilt' in params) {
		target.tilt = toNumber(params, 'tilt');
	}
	if (!Object.keys(target).length) {
		throw new Error('jump needs lng and lat, zoom, bearing or tilt');
	}
	return target;
};

const parseFlight = (params: Params) => {
	let keys: FlightKey[];
	if (params.keys) {
		keys = parseFlightKeys(JSON.parse(params.keys));
	} else if (hasOwn(FLIGHTS, params.name)) {
		keys = FLIGHTS[params.name];
	} else {
		throw new Error(`name has to be one of ${Object.keys(FLIGHTS).join(', ')}, or give keys`);
	}
	const speed = 'speed' in params ? toNumber(params, 'speed') : 1;
	if (speed <= 0) {
		throw new Error('speed has to be above 0');
	}
	return { path: createFlightPath(keys), speed };
};

const SWITCHES = {
	terrain: (isOn: boolean) => ({ isTerrainEnabled: isOn }),
	globe: (isOn: boolean) => ({ projection: isOn ? 'globe' : 'mercator' }) as const,
	tilt: (isOn: boolean) => ({ isTiltEnabled: isOn }),
	rotation: (isOn: boolean) => ({ isRotationEnabled: isOn }),
};

const OVERRIDE_KEYS = {
	terrain: 'isTerrainEnabled',
	globe: 'projection',
	tilt: 'isTiltEnabled',
	rotation: 'isRotationEnabled',
} as const;

const parseSet = (
	params: Params,
	overrides: View3dState['sessionOverrides']
): View3dState['sessionOverrides'] => {
	const names = Object.keys(params).filter((name) => name !== 'n');
	if (!names.length) {
		throw new Error(`set needs one of ${Object.keys(SWITCHES).join(', ')}`);
	}
	const next = { ...overrides };
	names.forEach((name) => {
		if (!hasOwn(SWITCHES, name)) {
			throw new Error(`unknown switch ${name}`);
		}
		const key = name as keyof typeof SWITCHES;
		const value = params[key];
		if ('saved' === value) {
			delete next[OVERRIDE_KEYS[key]];
		} else if ('on' === value || 'off' === value) {
			Object.assign(next, SWITCHES[key]('on' === value));
		} else {
			throw new Error(`${name} has to be on, off or saved`);
		}
	});
	return next;
};

export const createCommandHandler = (context: CommandContext) => {
	const { getMap, store, log, requestFrame, wait, now, setTimer, getIsFetching } = context;
	const { readUi, open, close } = createUiCommands(context);
	let count = 0;
	/** Ends the running flight. Null when there is none. */
	let stopFlight: (() => void) | null = null;

	const requireMap = () => {
		const map = getMap();
		if (!map) {
			throw new Error('the map is not there yet');
		}
		return map;
	};

	/** What is really drawn, not only switched on. */
	const readView3d = () => {
		const state = store.getState();
		return {
			// Without elevation files the ground is flat.
			terrain: selectIsTerrainShown(state) && !!selectHgtDirPath(state),
			globe: selectIsGlobeShown(state),
			tilt: selectIsTiltEnabled(state),
			rotation: selectIsRotationEnabled(state),
			isSuspended: selectIsSuspended(state),
		};
	};

	const startFlight = (params: Params, answer: Answer) => {
		const map = requireMap();
		const { path, speed } = parseFlight(params);
		stopFlight?.();

		let start: number | undefined;
		let last = 0;
		let frames = 0;
		let longestGap = 0;
		let isEnded = false;
		const end = (isStopped: boolean, error?: unknown) => {
			if (isEnded) {
				return;
			}
			isEnded = true;
			stopFlight = null;
			store.dispatch(setIsCenterPaused(false));
			answer({
				ok: undefined === error,
				event: 'ended',
				...(undefined !== error && { error: errorMessage(error) }),
				// Frames of the app's JavaScript, not of the map.
				frames,
				longestGapMs: Math.round(longestGap),
				durationMs: Math.round(last - (start ?? last)),
				isStopped,
			});
		};
		const step = (now: number) => {
			if (isEnded) {
				return;
			}
			if (undefined === start) {
				start = now;
			} else {
				longestGap = Math.max(longestGap, now - last);
			}
			last = now;
			const t = Math.min(path.seconds, ((now - start) / 1000) * speed);
			const moved = map.jumpTo(path.pose(t));
			frames++;
			if (t < path.seconds) {
				moved.catch((error) => end(true, error));
				requestFrame(step);
			} else {
				// The answer says whether the last one worked, too.
				moved.then(
					() => end(false),
					(error) => end(true, error)
				);
			}
		};
		stopFlight = () => end(true);
		// It would pull the camera back to the own position.
		store.dispatch(setIsCenterPaused(true));
		answer({ ok: true, event: 'started', seconds: path.seconds / speed });
		requestFrame(step);
	};

	/** Where the map is, and whether it stands still. */
	const readPosition = async (map: CommandMap) => {
		const before = await map.getPosition();
		await wait(STILL_AFTER_MS);
		const { center, zoomLevel, bearing, tilt } = await map.getPosition();
		return {
			center,
			zoom: zoomLevel,
			bearing,
			tilt,
			isStill:
				!stopFlight &&
				isEqual(
					[
						before.center,
						before.zoomLevel,
						before.bearing,
						before.tilt,
					],
					[
						center,
						zoomLevel,
						bearing,
						tilt,
					]
				),
		};
	};

	/** What the promise gives, or null when that takes longer. */
	const within = <T>(ms: number, promise: Promise<T>) =>
		new Promise<T | null>((resolve, reject) => {
			const cancel = setTimer(() => resolve(null), ms);
			promise.then(resolve, reject).finally(cancel);
		});

	const checkStill = async () => {
		const map = getMap();
		if (!map) {
			await wait(STILL_AFTER_MS);
			return false;
		}
		// A map which is just being made is not still.
		return readPosition(map).then(
			(position) => position.isStill,
			() => false
		);
	};

	/** Waits until no task and no query runs and the map stands still. */
	const waitUntilReady = async (params: Params, answer: Answer) => {
		const timeout = 'timeout' in params ? toNumber(params, 'timeout') : WAIT_TIMEOUT_MS;
		if (timeout <= 0 || timeout > WAIT_TIMEOUT_MAX_MS) {
			throw new Error(`timeout has to be above 0 and at most ${WAIT_TIMEOUT_MAX_MS}`);
		}
		const start = now();
		let passed = 0;
		let isStill = false;
		for (;;) {
			// A check which hangs must not hold back the answer.
			const remaining = timeout - (now() - start);
			const checked = await within(remaining, checkStill());
			isStill = checked ?? isStill;
			const busy = store.getState().ui.busyKeys;
			const isFetching = getIsFetching();
			passed = checked && !busy.length && !isFetching ? passed + 1 : 0;
			const waitedMs = Math.round(now() - start);
			if (passed >= WAIT_CHECKS) {
				answer({ ok: true, waitedMs });
				return;
			}
			if (null === checked || waitedMs >= timeout) {
				answer({ ok: false, error: 'not ready in time', busy, isStill, isFetching });
				return;
			}
		}
	};

	const commands: Record<string, Command> = {
		jump: async (params, answer) => {
			const map = requireMap();
			const target = parseJump(params);
			stopFlight?.();
			await map.jumpTo(target);
			answer({ ok: true });
		},
		flight: startFlight,
		stop: (_params, answer) => {
			stopFlight?.();
			answer({ ok: true });
		},
		state: async (_params, answer) => {
			const map = getMap();
			// Without a map all but the position.
			const position = map ? await within(STATE_TIMEOUT_MS, readPosition(map)) : {};
			if (!position) {
				throw new Error('the map does not answer');
			}
			// Whether the tiles are loaded is not known to the app.
			answer({
				ok: true,
				...position,
				isFlying: !!stopFlight,
				view3d: readView3d(),
				ui: readUi(),
			});
		},
		set: (params, answer) => {
			const overrides = parseSet(params, store.getState().view3d.sessionOverrides);
			store.dispatch(setSessionOverrides(overrides));
			answer({ ok: true, view3d: readView3d() });
		},
		get: ({ path }, answer, toLine) => {
			if (!path) {
				throw new Error('get needs a path, like ui.uiItemKeys');
			}
			answer(fitAnswer(path, toAnswerable(readPath(store.getState(), path)), toLine));
		},
		wait: waitUntilReady,
		open,
		close,
	};

	/** Takes any link and ignores those which are no commands. */
	return async (url: string | null) => {
		let n: number | undefined;
		let command: string | undefined;
		const toLine = (data: object) => LOG_PREFIX + JSON.stringify({ n, command, ...data });
		const answer: Answer = (data) => log(toLine(data));
		try {
			const link = url ? parseCommandLink(url) : null;
			if (!link) {
				return;
			}
			command = link.command;
			n = /^\d+$/.test(link.params.n ?? '') ? Number(link.params.n) : ++count;
			if (!hasOwn(commands, command)) {
				throw new Error('unknown command');
			}
			await commands[command]!(link.params, answer, toLine);
		} catch (error) {
			n ??= ++count;
			answer({ ok: false, error: errorMessage(error) });
		}
	};
};
