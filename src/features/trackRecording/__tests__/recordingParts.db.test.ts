/**
 * Feeds GNSS fixes into the recording listener, on a real SQLite database
 * (node:sqlite) with a small size limit.  Only the SpatiaLite parts are
 * replaced: a geometry is stored as its GeoJSON text.
 */

/**
 * External dependencies
 */
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient } from '@tanstack/react-query';
import { drizzle } from 'drizzle-orm/op-sqlite';

/**
 * Internal dependencies
 */
import { dbConnection } from '../../dbLoader/DBConnection';
import bottomDrawer, { setActiveKey } from '../../bottomDrawer/slice';
import general from '../../general/slice';
import gnss from '../../gnss/slice';
import lineFollow from '../../lineFollow/slice';
import lines, { setLineColor, setLineRamp } from '../../lines/slice';
import trackRecording, {
	confirmRecordingResume,
	continueRecording,
	discardRecordingResume,
	setActiveLineId,
	setActiveTrackId,
	setRecordingStartTime,
	startRecording,
	stopRecording,
	writeGnssPosition,
} from '../slice';
import '../connectStorage';
import { listenerMiddleware } from '../../../store/listenerMiddleware';
import { haversineLineLength } from '../../../lib/formatting';
import { queryRecordingPart } from '../db/recordingParts';

jest.mock('../../lines/utils/limitPoints', () => ({
	...jest.requireActual('../../lines/utils/limitPoints'),
	LINE_MAX_POINTS: 4,
}));
jest.mock('../backgroundTask', () => ({
	startRecordingTask: jest.fn(async () => {}),
	stopRecordingTask: jest.fn(async () => {}),
}));
/** Holds back the geometry queries until it resolves. */
let mockGeometryGate: Promise<void> | null = null;
jest.mock('../../lines/db/queryFns', () => ({
	...jest.requireActual('../../lines/db/queryFns'),
	queryLineGeom: async ({ queryKey }: { queryKey: [string, number] }) => {
		await mockGeometryGate;
		const result = await require('../../dbLoader/DBConnection').dbConnection.op.execute(
			'SELECT geometry FROM lines WHERE id = ?',
			[queryKey[1]]
		);
		return result.rows.length ? { geometry: JSON.parse(result.rows[0].geometry) } : null;
	},
}));

// Jest strips the `node:` prefix of core modules, and `sqlite` only exists
// with it — so load it around Jest's module system.
const { DatabaseSync } = (process as any).getBuiltinModule('node:sqlite');

/** The n-th fix: heading east, climbing 1 m, every 10 s. */
const coordAt = (n: number) => [
	8 + n / 1000,
	50,
	100 + n,
];

describe('a track longer than a line may be', () => {
	const original = {
		op: dbConnection.op,
		drizzle: dbConnection.drizzle,
		queryClient: dbConnection.queryClient,
	};
	let db: any;
	let failOn: RegExp | null;
	let onQuery: ((sql: string) => void) | null;
	let store: ReturnType<typeof createStore>;
	let fixes: number;

	const createStore = () =>
		configureStore({
			reducer: { bottomDrawer, general, gnss, lineFollow, lines, trackRecording },
			middleware: (getDefault) =>
				getDefault({ serializableCheck: false }).prepend(listenerMiddleware.middleware),
		});

	const all = (sql: string, ...params: unknown[]): any[] => db.prepare(sql).all(...params);

	const run = (sql: string, params: unknown[] = []) => {
		if (failOn?.test(sql)) {
			throw new Error('disk full');
		}
		onQuery?.(sql);
		return db.prepare(sql).all(...params);
	};

	const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

	const send = async (count: number) => {
		for (let i = 0; i < count; i++) {
			const [
				lng,
				lat,
				altitude,
			] = coordAt(fixes);
			store.dispatch(
				writeGnssPosition({
					lng,
					lat,
					altitude,
					gnssAltitude: altitude,
					elevationSource: 'gnss',
					accuracy: 3,
					bearing: 90,
					timestamp: fixes * 10000,
				} as any)
			);
			fixes++;
			await settle();
		}
	};

	const readLines = () =>
		all('SELECT id, title, geometry FROM lines ORDER BY id').map((line) => ({
			id: line.id as number,
			title: line.title as string | null,
			coords: JSON.parse(line.geometry).coordinates as number[][],
		}));

	const state = () => store.getState().trackRecording;

	beforeEach(() => {
		failOn = null;
		onQuery = null;
		mockGeometryGate = null;
		fixes = 0;
		db = new DatabaseSync(':memory:');
		const toText = (json: string) => JSON.stringify(JSON.parse(json));
		db.function('GeomFromGeoJSON', toText);
		db.function('AsGeoJSON', (g: string) => g);
		db.function('ST_NPoints', (g: string) => JSON.parse(g).coordinates.length);
		db.function('ST_AddPoint', (g: string, point: string, _at: number) => {
			const line = JSON.parse(g);
			line.coordinates.push(JSON.parse(point).coordinates);
			return JSON.stringify(line);
		});
		db.exec(`
			CREATE TABLE lines (id INTEGER PRIMARY KEY AUTOINCREMENT,
				created_at TEXT DEFAULT '2026-05-01 08:00:00' NOT NULL,
				modified_at TEXT DEFAULT 'now' NOT NULL, custom_date TEXT DEFAULT '2026-05-01 08:00:00',
				title TEXT, data TEXT, geometry TEXT NOT NULL);
			CREATE TABLE tags (id INTEGER PRIMARY KEY AUTOINCREMENT, timestamp TEXT DEFAULT 'now',
				label TEXT, notes TEXT, data TEXT);
			CREATE TABLE tags_to_lines (id INTEGER PRIMARY KEY, tag_id INTEGER NOT NULL, line_id INTEGER NOT NULL);
			CREATE TABLE tracks (id INTEGER PRIMARY KEY AUTOINCREMENT, line_id INTEGER, title TEXT, settings TEXT, data TEXT);
			CREATE TABLE track_points (id INTEGER PRIMARY KEY, track_id INTEGER NOT NULL, line_id INTEGER NOT NULL,
				point_index INTEGER NOT NULL, timestamp INTEGER NOT NULL, speed REAL, accuracy REAL, bearing REAL,
				gnss_altitude REAL, elevation_source TEXT NOT NULL, data TEXT);
			INSERT INTO tags (id, label) VALUES (1, 'recorded');
		`);
		const execute = async (sql: string, params?: unknown[]) => ({
			rows: run(sql, params),
			rowsAffected: 0,
		});
		const op = {
			execute,
			executeAsync: execute,
			executeRawAsync: async (sql: string, params: unknown[] = []) => {
				const statement = db.prepare(sql);
				statement.setReturnArrays(true);
				return statement.all(...params);
			},
			transaction: async (fn: (tx: any) => Promise<void>) => {
				db.exec('BEGIN');
				try {
					await fn({ execute });
					db.exec('COMMIT');
				} catch (err) {
					db.exec('ROLLBACK');
					throw err;
				}
			},
		};
		(dbConnection as any).op = op;
		(dbConnection as any).drizzle = drizzle(op as any);
		// No timers which would keep Jest running.
		(dbConnection as any).queryClient = new QueryClient({
			defaultOptions: { queries: { gcTime: Infinity } },
		});
		store = createStore();
	});

	afterEach(async () => {
		await store.dispatch(stopRecording() as any);
		await settle();
		(dbConnection.queryClient as QueryClient).clear();
		db.close();
		jest.restoreAllMocks();
		Object.assign(dbConnection, original);
	});

	const record = async (count: number) => {
		await store.dispatch(startRecording() as any);
		await send(count);
	};

	it('goes on in new lines that share their end points', async () => {
		await record(9);

		const parts = readLines();
		expect(parts.map((p) => p.coords)).toEqual([
			[
				0,
				1,
				2,
				3,
			].map(coordAt),
			[
				3,
				4,
				5,
				6,
			].map(coordAt),
			[
				6,
				7,
				8,
			].map(coordAt),
		]);
		expect(parts.map((p) => p.title)).toEqual([
			null,
			expect.stringMatching(/^\d{4}-\d\d-\d\d .* \(2\)$/),
			expect.stringMatching(/^\d{4}-\d\d-\d\d .* \(3\)$/),
		]);
		expect(parts[2].title).toBe(parts[1].title!.replace('(2)', '(3)'));
		expect(state().activeLineId).toBe(parts[2].id);
		expect(state().isRecording).toBe(true);
	});

	it('gives every part its tags, its track and its points', async () => {
		await record(9);

		expect(all('SELECT line_id FROM tags_to_lines WHERE tag_id = 1')).toHaveLength(3);
		for (const line of readLines()) {
			const [track] = all('SELECT id FROM tracks WHERE line_id = ?', line.id);
			const rows = all(
				'SELECT * FROM track_points WHERE line_id = ? ORDER BY point_index',
				line.id
			);
			expect(
				rows.map((r) => [
					r.point_index,
					r.timestamp,
					r.track_id,
				])
			).toEqual(
				line.coords.map((c, i) => [
					i,
					(c[2] - 100) * 10000,
					track.id,
				])
			);
		}
		expect(state().activeTrackId).toBe(3);
	});

	it('does not start the statistics at zero again', async () => {
		await record(9);

		const total = haversineLineLength(Array.from({ length: 9 }, (_, i) => coordAt(i)));
		expect(state().recordedDistanceM).toBeCloseTo(total, 6);
		const part = await queryRecordingPart(state().activeLineId!);
		expect(part).toEqual({
			part: 3,
			previousLineId: 2,
			createdAt: expect.any(Number),
			before: expect.objectContaining({
				startTime: 0,
				movingDurationMs: 60000,
				pointCount: 6,
				ascentM: 6,
				descentM: 0,
				minElevation: 100,
				maxElevation: 106,
			}),
		});
	});

	it('selects the new line and gives it colour and ramp of the full one', async () => {
		await record(4);
		const [first] = readLines();
		store.dispatch(setLineColor({ lineId: first.id, color: '#123456' }));
		store.dispatch(setLineRamp({ lineId: first.id, rampKey: 'slope' }));

		await send(1);

		const next = state().activeLineId!;
		expect(next).not.toBe(first.id);
		expect(store.getState().lines.selected).toEqual([first.id, next]);
		expect(store.getState().lines.lineColors[next]).toBe('#123456');
		expect(store.getState().lines.lineRamps[next]).toBe('slope');
		expect(store.getState().bottomDrawer.activeKey).toBe(`chart:line:${next}`);
	});

	it('leaves another chart selected', async () => {
		await record(4);
		store.dispatch(setActiveKey('chart:line:99'));

		await send(1);

		expect(store.getState().bottomDrawer.activeKey).toBe('chart:line:99');
	});

	it('never stores a full line longer when the new part fails', async () => {
		jest.spyOn(console, 'error').mockImplementation(() => {});
		await record(4);
		failOn = /^insert into "tracks"/i;

		await send(2);

		expect(readLines().map((p) => p.coords.length)).toEqual([4]);

		failOn = null;
		await send(1);

		expect(readLines().map((p) => p.coords)).toEqual([
			[
				0,
				1,
				2,
				3,
			].map(coordAt),
			[3, 6].map(coordAt),
		]);
	});

	it('ends in the new part when stopped while it is created', async () => {
		await record(4);
		onQuery = (sql) => {
			if (/^insert into "lines"/i.test(sql)) {
				onQuery = null;
				store.dispatch(stopRecording() as any);
			}
		};

		await send(1);

		const [, next] = readLines();
		expect(state().isRecording).toBe(false);
		expect(state().activeLineId).toBeNull();
		expect(state().pausedLineId).toBe(next.id);
		expect(state().lastRecordedLineId).toBe(next.id);
		expect(store.getState().lines.selected).toContain(next.id);
	});

	/** Runs `action` once, when the first matching statement is executed. */
	const onceOn = (pattern: RegExp, action: () => void) => {
		onQuery = (sql) => {
			if (pattern.test(sql)) {
				onQuery = null;
				action();
			}
		};
	};

	const pointCounts = () =>
		readLines().map(
			(line) => all('SELECT id FROM track_points WHERE line_id = ?', line.id).length
		);

	it('refreshes the tags table, as the new part has tags', async () => {
		const queryClient = dbConnection.queryClient as QueryClient;
		queryClient.setQueryData(['tagsTable'], []);

		await record(5);

		expect(queryClient.getQueryState(['tagsTable'])?.isInvalidated).toBe(true);
	});

	/** A new app start which restores this and continues the recording. */
	const restartWith = async (lineId: number, trackId: number, startTime: number) => {
		store = createStore();
		store.dispatch(setRecordingStartTime(startTime));
		store.dispatch(setActiveTrackId(trackId));
		store.dispatch(setActiveLineId(lineId));
		await store.dispatch(confirmRecordingResume() as any);
		await send(1);
	};

	it('resumes in the new part when killed before it was saved', async () => {
		await record(4);
		const full = state().activeLineId!;
		const startTime = state().recordingStartTime!;
		store.dispatch(setLineColor({ lineId: full, color: '#123456' }));
		await send(1);
		const next = state().activeLineId!;

		// The stored state still names the full line, with either track.
		await restartWith(full, state().activeTrackId!, startTime);

		expect(readLines().map((p) => p.coords.length)).toEqual([4, 3]);
		expect(state().activeLineId).toBe(next);
		expect(
			all('SELECT line_id FROM tracks WHERE id = ?', state().activeTrackId)[0].line_id
		).toBe(next);
		expect(store.getState().lines.selected).toContain(next);
		expect(pointCounts()).toEqual([4, 3]);
	});

	it('ends in the new part when discarded after such a kill', async () => {
		await record(4);
		const full = state().activeLineId!;
		const startTime = state().recordingStartTime!;
		await send(1);
		const next = state().activeLineId!;
		store = createStore();
		store.dispatch(setRecordingStartTime(startTime));
		store.dispatch(setActiveLineId(full));

		await store.dispatch(discardRecordingResume() as any);

		expect(state().lastRecordedLineId).toBe(next);
		expect(state().activeLineId).toBeNull();
	});

	it('resumes on a full line which was continued although it has a next part', async () => {
		await record(5);
		const [first] = readLines();
		await store.dispatch(stopRecording() as any);
		await settle();
		await store.dispatch(continueRecording(first.id) as any);
		await settle();

		await restartWith(first.id, state().activeTrackId!, state().recordingStartTime! + 1);

		expect(readLines().map((p) => p.coords.length)).toEqual([
			4,
			2,
			2,
		]);
	});

	it('knows the distance when stopped and continued while a part is created', async () => {
		await record(4);
		const full = state().activeLineId!;
		let release = () => {};
		onceOn(/^insert into "lines"/i, () => {
			store.dispatch(stopRecording() as any);
			// The distance of the continued line stays unknown until later.
			mockGeometryGate = new Promise((resolve) => (release = resolve));
			store.dispatch(continueRecording(full) as any);
		});

		await send(1);
		release();
		await settle();

		expect(state().recordedDistanceM).toBeCloseTo(
			haversineLineLength(
				[
					0,
					1,
					2,
					3,
					4,
				].map(coordAt)
			),
			6
		);
	});

	it('has the speed of the fix after a part started by the first one', async () => {
		await record(4);
		const full = state().activeLineId!;
		await store.dispatch(stopRecording() as any);
		await store.dispatch(continueRecording(full) as any);
		await settle();

		await send(2);

		const [last] = all('SELECT speed FROM track_points ORDER BY id DESC LIMIT 1');
		expect(last.speed).toBeGreaterThan(0);
	});

	it.each([
		['the points are counted', /ST_NPoints/],
		['the distance is read', /^SELECT geometry/],
	])('keeps the data of a fix when stopped while %s', async (_when, pattern) => {
		await record(2);
		const lineId = state().activeLineId!;
		await store.dispatch(stopRecording() as any);
		await store.dispatch(continueRecording(lineId) as any);
		await settle();
		onceOn(pattern, () => store.dispatch(stopRecording() as any));

		await send(1);

		expect(readLines()[0].coords).toHaveLength(3);
		expect(pointCounts()).toEqual([3]);
	});

	it('continues the last part, also when that one is full', async () => {
		await record(7);
		const last = state().activeLineId!;
		await store.dispatch(stopRecording() as any);
		expect(state().lastRecordedLineId).toBe(last);

		await store.dispatch(continueRecording(last) as any);
		await settle();
		await send(1);

		expect(readLines().map((p) => p.coords.length)).toEqual([
			4,
			4,
			2,
		]);
		expect(readLines()[2].coords[0]).toEqual(coordAt(6));
		expect(readLines()[2].title).toMatch(/ \(3\)$/);
		expect(state().recordedDistanceM).toBeCloseTo(
			haversineLineLength(Array.from({ length: 8 }, (_, i) => coordAt(i))),
			6
		);
	});
});
