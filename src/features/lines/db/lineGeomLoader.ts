/**
 * External dependencies
 */
import { Position } from 'geojson';

/**
 * Internal dependencies
 */
import { LinePartial } from '../types';
import { Area, areasIntersect, containsArea, expandArea, getLineArea } from '../utils/lineArea';
import { getLineOrder } from '../utils/lineOrder';
import { createNewestFirstQueue } from '../utils/newestFirstQueue';

/** Loaded lines are kept this far around the area, as a share of its size. */
const KEEP_MARGIN = 0.5;

/** A loaded area that is this many times as wide or high as needed is given up. */
const MAX_AREA_RATIO = 4;

/** How long the lines of the last tolerance are kept, for zooming back. */
const KEEP_TOLERANCE_MS = 10 * 1000;

/** A line on the map. The same object as long as the line doesn't change. */
export interface LoadedLine {
	id: number;
	/** See getLineOrder. */
	order: number;
	/** Simplified. The same array as long as the geometry doesn't change. */
	coordinates: Position[];
	/** Bounding box of the coordinates. */
	area: Area;
}

export interface LineGeomRequest {
	lineIds: number[];
	tolerance: number;
	area: Area;
}

/** The lines loaded for one tolerance. */
interface Level {
	lines: Map<number, LoadedLine>;
	/** For these ids, every line that touches `area` is in `lines`. */
	checkedIds: Set<number>;
	area: Area | null;
	/** Changed in the database since they were loaded. Still shown until then. */
	outdatedIds: Set<number>;
}

const haveSameCoordinates = (a: Position[], b: Position[]): boolean => {
	if (a.length !== b.length) {
		return false;
	}
	for (let i = 0; i < a.length; i++) {
		if (a[i].length !== b[i].length) {
			return false;
		}
		for (let j = 0; j < a[i].length; j++) {
			if (a[i][j] !== b[i][j]) {
				return false;
			}
		}
	}
	return true;
};

const toLoadedLine = (row: LinePartial, previous?: LoadedLine): LoadedLine | undefined => {
	const coordinates = row.geometry?.coordinates;
	if (!coordinates?.length) {
		return undefined;
	}
	const order = getLineOrder(row.id, row.created_at);
	if (
		previous &&
		previous.order === order &&
		haveSameCoordinates(previous.coordinates, coordinates)
	) {
		return previous;
	}
	return { id: row.id, order, coordinates, area: getLineArea(coordinates) };
};

/**
 * Keeps the lines that are on the map, and loads only what is missing for
 * another area or selection. Runs one database query at a time.
 */
export const createLineGeomLoader = ({
	fetchRows,
	getDatabase,
}: {
	/** The requested lines that touch the area, with geometry and created_at. */
	fetchRows: (request: LineGeomRequest) => Promise<LinePartial[]>;
	/** Everything is forgotten when this returns something else. */
	getDatabase: () => unknown;
}) => {
	const queue = createNewestFirstQueue();
	const levels = new Map<number, Level>();
	let database: unknown;
	/** The tolerance that was asked for last. */
	let currentTolerance: number | undefined;
	let dropTimer: ReturnType<typeof setTimeout> | undefined;
	/** Counts the changes that may concern all lines. */
	let version = 0;
	/** Single lines that changed since the running query started. */
	const changedIds = new Set<number>();

	const dropOtherLevelsLater = () => {
		clearTimeout(dropTimer);
		if (levels.size < 2) {
			return;
		}
		dropTimer = setTimeout(() => {
			for (const tolerance of [...levels.keys()]) {
				if (tolerance !== currentTolerance) {
					levels.delete(tolerance);
				}
			}
		}, KEEP_TOLERANCE_MS);
	};

	const setArea = (level: Level, area: Area) => {
		level.area = area;
		const keepArea = expandArea(area, KEEP_MARGIN);
		for (const line of [...level.lines.values()]) {
			if (!areasIntersect(line.area, keepArea)) {
				level.lines.delete(line.id);
			}
		}
	};

	/** Give up most of an area that is much larger than what is needed now. */
	const shrinkArea = (level: Level, area: Area) => {
		if (
			level.area &&
			containsArea(level.area, area) &&
			(level.area[2] - level.area[0] > (area[2] - area[0]) * MAX_AREA_RATIO ||
				level.area[3] - level.area[1] > (area[3] - area[1]) * MAX_AREA_RATIO)
		) {
			setArea(level, area);
		}
	};

	const isCovered = (level: Level, area: Area) => !!level.area && containsArea(level.area, area);

	const getMissingIds = (level: Level, { lineIds, area }: LineGeomRequest) => {
		const present = isCovered(level, area) ? level.checkedIds : level.lines;
		return lineIds.filter((id) => !present.has(id) || level.outdatedIds.has(id));
	};

	/** After everything for the request is loaded: forget the other lines. */
	const keepOnly = (level: Level, selectedIds: Set<number>) => {
		for (const id of [...level.lines.keys()]) {
			if (!selectedIds.has(id)) {
				level.lines.delete(id);
			}
		}
		level.checkedIds = selectedIds;
	};

	const getResult = (level: Level, selectedIds: Set<number>) =>
		[...level.lines.values()]
			.filter((line) => selectedIds.has(line.id))
			.sort((a, b) => a.order - b.order);

	/** The lines for the request, if no query is needed. */
	const getFromMemory = (request: LineGeomRequest): LoadedLine[] | undefined => {
		const level = levels.get(request.tolerance);
		if (!level || !isCovered(level, request.area) || getMissingIds(level, request).length > 0) {
			return undefined;
		}
		const selectedIds = new Set(request.lineIds);
		// A running query relies on the state it started with.
		if (!queue.isBusy()) {
			shrinkArea(level, request.area);
			keepOnly(level, selectedIds);
			level.outdatedIds = new Set();
			dropOtherLevelsLater();
		}
		return getResult(level, selectedIds);
	};

	const loadMissing = async (
		request: LineGeomRequest,
		signal?: AbortSignal
	): Promise<LoadedLine[]> => {
		for (;;) {
			const level: Level = levels.get(request.tolerance) ?? {
				lines: new Map(),
				checkedIds: new Set(),
				area: null,
				outdatedIds: new Set(),
			};
			shrinkArea(level, request.area);
			const area = isCovered(level, request.area) ? level.area! : request.area;
			const missingIds = getMissingIds(level, request);

			const startVersion = version;
			changedIds.clear();
			const rows = missingIds.length
				? await fetchRows({ lineIds: missingIds, tolerance: request.tolerance, area })
				: [];

			// Lines were changed while the query ran, it may have read the old state.
			if (version !== startVersion) {
				if (signal?.aborted) {
					throw new Error('Aborted');
				}
				continue;
			}

			const rowById = new Map(rows.map((row) => [row.id, row]));
			for (const id of missingIds) {
				const row = rowById.get(id);
				const line = row && toLoadedLine(row, level.lines.get(id));
				if (line) {
					level.lines.set(id, line);
				} else {
					level.lines.delete(id);
				}
			}
			const selectedIds = new Set(request.lineIds);
			keepOnly(level, selectedIds);
			level.outdatedIds = new Set([...changedIds].filter((id) => selectedIds.has(id)));
			if (level.area !== area) {
				setArea(level, area);
			}
			levels.set(request.tolerance, level);
			dropOtherLevelsLater();
			return getResult(level, selectedIds);
		}
	};

	/** Call when any line may have changed in the database. */
	const invalidate = () => {
		version++;
		for (const [tolerance, level] of [...levels]) {
			if (tolerance !== currentTolerance) {
				levels.delete(tolerance);
				continue;
			}
			// The lines stay, to recognize those that are still the same.
			level.area = null;
			level.checkedIds = new Set();
			level.outdatedIds = new Set(level.lines.keys());
		}
	};

	return {
		load: async (request: LineGeomRequest, signal?: AbortSignal): Promise<LoadedLine[]> => {
			if (database !== getDatabase()) {
				database = getDatabase();
				version++;
				levels.clear();
			}
			currentTolerance = request.tolerance;
			if (!request.lineIds.length) {
				// What a running query brings isn't needed any more.
				version++;
				levels.clear();
				return [];
			}
			return getFromMemory(request) ?? queue.run(() => loadMissing(request, signal), signal);
		},
		invalidate,
		/** Call when one line changed. It is read again with the next load. */
		invalidateLine: (id: number) => {
			changedIds.add(id);
			for (const level of levels.values()) {
				level.outdatedIds.add(id);
			}
		},
	};
};
