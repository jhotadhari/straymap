/**
 * Runs the startup repair against a real SQLite database (node:sqlite),
 * so rollback and row moves are tested as they happen, not as mocked.
 * Only the SpatiaLite parts are replaced: `GeomFromGeoJSON` builds the
 * internal blob the repair reads.
 */

/**
 * External dependencies
 */
import { drizzle } from 'drizzle-orm/op-sqlite';

/**
 * Internal dependencies
 */
import { dbConnection } from '../../dbLoader/DBConnection';
import { parseSpatiaLiteBlob, repairGiantGeometries } from '../db/repairGiantGeometries';
import { LINE_MAX_POINTS } from '../utils/limitPoints';

// Jest strips the `node:` prefix of core modules, and `sqlite` only exists
// with it — so load it around Jest's module system.
const { DatabaseSync } = (process as any).getBuiltinModule('node:sqlite');

const POINTS = LINE_MAX_POINTS * 2 + 10;

const toBlob = (coords: number[][]): Uint8Array => {
	const bytes = new Uint8Array(48 + coords.length * 24);
	const view = new DataView(bytes.buffer);
	bytes[1] = 1;
	view.setUint32(2, 4326, true);
	bytes[38] = 0x7c;
	view.setUint32(39, 1002, true);
	view.setUint32(43, coords.length, true);
	coords.forEach((coord, i) =>
		coord.forEach((value, axis) => view.setFloat64(47 + i * 24 + axis * 8, value, true))
	);
	bytes[bytes.length - 1] = 0xfe;
	return bytes;
};

const coordAt = (i: number) => [
	i / 1000,
	i / 2000,
	i,
];

describe('repairGiantGeometries on a database', () => {
	const original = { op: dbConnection.op, drizzle: dbConnection.drizzle };
	let db: any;
	/** Makes the matching statement fail. */
	let failOn: RegExp | null;

	const all = (sql: string, ...params: unknown[]): any[] => db.prepare(sql).all(...params);

	const run = (sql: string, params: unknown[] = []) => {
		if (failOn?.test(sql)) {
			throw new Error('disk full');
		}
		return { rows: db.prepare(sql).all(...params), rowsAffected: 0 };
	};

	const addLine = (id: number, count: number) =>
		db
			.prepare(
				`INSERT INTO lines (id, created_at, modified_at, custom_date, title, data, geometry)
				VALUES (?, '2026-01-01', '2026-01-02', '2026-01-03', 'Tour', '{"a":1}', ?)`
			)
			.run(id, toBlob(Array.from({ length: count }, (_, i) => coordAt(i))));

	const addPoints = (table: 'line_points' | 'track_points', count: number) => {
		const insert = db.prepare(
			table === 'line_points'
				? 'INSERT INTO line_points (line_id, point_index, timestamp) VALUES (1, ?, ?)'
				: `INSERT INTO track_points (track_id, line_id, point_index, timestamp, elevation_source)
					VALUES (7, 1, ?, ?, 'gnss')`
		);
		db.exec('BEGIN');
		for (let i = 0; i < count; i++) {
			insert.run(i, i);
		}
		db.exec('COMMIT');
	};

	/** Lines in track order with the z of their first and last coordinate. */
	const readParts = () =>
		all('SELECT *, hex(geometry) AS h FROM lines ORDER BY title').map((line) => {
			const coords = parseSpatiaLiteBlob(line.h)!;
			return {
				id: line.id,
				title: line.title,
				first: coords[0][2],
				last: coords[coords.length - 1][2],
			};
		});

	/** Per line: number of rows, and whether each still sits on its own coordinate. */
	const readPoints = (table: string, starts: Record<number, number>) =>
		Object.entries(starts).map(([id, start]) => {
			const rows = all(
				`SELECT point_index, timestamp FROM ${table} WHERE line_id = ? ORDER BY point_index`,
				Number(id)
			);
			return {
				count: rows.length,
				aligned: rows.every((r, i) => r.point_index === i && r.timestamp === start + i),
			};
		});

	beforeEach(() => {
		failOn = null;
		db = new DatabaseSync(':memory:');
		db.function('GeomFromGeoJSON', (json: string) => toBlob(JSON.parse(json).coordinates));
		db.exec(`
			CREATE TABLE lines (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT DEFAULT 'now' NOT NULL,
				modified_at TEXT DEFAULT 'now' NOT NULL, custom_date TEXT DEFAULT 'now', title TEXT, data TEXT,
				geometry BLOB NOT NULL);
			CREATE TABLE tags_to_lines (id INTEGER PRIMARY KEY, tag_id INTEGER NOT NULL, line_id INTEGER NOT NULL);
			CREATE TABLE line_points (id INTEGER PRIMARY KEY, line_id INTEGER NOT NULL,
				point_index INTEGER NOT NULL, timestamp INTEGER NOT NULL, speed REAL, data TEXT);
			CREATE TABLE tracks (id INTEGER PRIMARY KEY AUTOINCREMENT, line_id INTEGER, title TEXT, settings TEXT, data TEXT);
			CREATE TABLE track_points (id INTEGER PRIMARY KEY, track_id INTEGER NOT NULL, line_id INTEGER NOT NULL,
				point_index INTEGER NOT NULL, timestamp INTEGER NOT NULL, speed REAL, accuracy REAL, bearing REAL,
				gnss_altitude REAL, elevation_source TEXT NOT NULL, data TEXT);
			CREATE TABLE routes (id INTEGER PRIMARY KEY, line_id INTEGER);
			INSERT INTO tags_to_lines (tag_id, line_id) VALUES (2, 1), (5, 1);
		`);
		const op = {
			execute: async (sql: string, params?: unknown[]) => run(sql, params),
			// Same contract as op-sqlite: commit when the callback
			// resolves, roll back and reject when it rejects.
			transaction: async (fn: (tx: any) => Promise<void>) => {
				db.exec('BEGIN');
				try {
					await fn({
						execute: async (sql: string, params?: unknown[]) => run(sql, params),
					});
					db.exec('COMMIT');
				} catch (err) {
					db.exec('ROLLBACK');
					throw err;
				}
			},
		};
		(dbConnection as any).op = op;
		(dbConnection as any).drizzle = drizzle(op as any);
	});

	afterEach(() => {
		db.close();
		jest.restoreAllMocks();
		Object.assign(dbConnection, original);
	});

	it('gives every part its coordinates, tags and metadata', async () => {
		addLine(1, POINTS);

		expect(await repairGiantGeometries()).toBe(1);

		expect(readParts()).toEqual([
			{ id: 2, title: 'Tour (1/3)', first: 0, last: 29999 },
			{ id: 3, title: 'Tour (2/3)', first: 29999, last: 59998 },
			{ id: 1, title: 'Tour (3/3)', first: 59998, last: POINTS - 1 },
		]);
		expect(all('SELECT DISTINCT created_at, custom_date, data FROM lines')).toEqual([
			expect.objectContaining({
				created_at: '2026-01-01',
				custom_date: '2026-01-03',
				data: '{"a":1}',
			}),
		]);
		expect(
			all(
				'SELECT line_id, group_concat(tag_id) AS tags FROM tags_to_lines GROUP BY line_id'
			).map((r) => ({ ...r }))
		).toEqual([
			{ line_id: 1, tags: '2,5' },
			{ line_id: 2, tags: '2,5' },
			{ line_id: 3, tags: '2,5' },
		]);
	});

	it('moves the point times of an imported line to the right part', async () => {
		addLine(1, POINTS);
		addPoints('line_points', POINTS);

		await repairGiantGeometries();

		expect(readPoints('line_points', { 1: 59998, 2: 0, 3: 29999 })).toEqual([
			{ count: 12, aligned: true },
			{ count: 30000, aligned: true },
			{ count: 30000, aligned: true },
		]);
	});

	it('moves the points of a recording and keeps its track on the last part', async () => {
		db.exec(
			`INSERT INTO tracks (id, line_id, settings, data) VALUES (7, 1, '{"minTime":2}', '{"pointCount":1}')`
		);
		addLine(1, POINTS);
		addPoints('track_points', POINTS);

		await repairGiantGeometries();

		expect(readPoints('track_points', { 1: 59998, 2: 0, 3: 29999 })).toEqual([
			{ count: 12, aligned: true },
			{ count: 30000, aligned: true },
			{ count: 30000, aligned: true },
		]);
		// Continuing the recording finds the original track on the line
		// that ends where the recording ended.
		expect(all('SELECT id FROM tracks WHERE line_id = 1')[0].id).toBe(7);
		expect(all('SELECT settings FROM tracks WHERE line_id IN (2, 3)')).toHaveLength(2);
		expect(
			all(
				`SELECT 1 FROM track_points p JOIN tracks t ON t.id = p.track_id WHERE t.line_id != p.line_id`
			)
		).toHaveLength(0);
	});

	it.each([
		['adding a part', /^insert into "lines"/i],
		['copying the tags', /^insert into "tags_to_lines"/i],
		['moving the points', /^update "line_points"/i],
		['shortening the original', /^update "lines"/i],
	])('changes nothing when %s fails', async (_step, pattern) => {
		jest.spyOn(console, 'error').mockImplementation(() => {});
		addLine(1, POINTS);
		addPoints('line_points', 10);
		failOn = pattern;

		expect(await repairGiantGeometries()).toBe(0);

		expect(readParts()).toEqual([{ id: 1, title: 'Tour', first: 0, last: POINTS - 1 }]);
		expect(all('SELECT * FROM tags_to_lines')).toHaveLength(2);
		expect(all('SELECT * FROM line_points WHERE line_id = 1')).toHaveLength(10);
	});

	it('keeps the line of a planned route in one piece', async () => {
		db.exec('INSERT INTO routes (id, line_id) VALUES (9, 1)');
		addLine(1, POINTS);

		expect(await repairGiantGeometries()).toBe(1);

		expect(readParts()).toEqual([{ id: 1, title: 'Tour', first: 0, last: POINTS - 1 }]);
		const { h } = all('SELECT hex(geometry) AS h FROM lines')[0];
		expect(parseSpatiaLiteBlob(h)!.length).toBeLessThanOrEqual(LINE_MAX_POINTS);
		expect(all('SELECT * FROM tags_to_lines')).toHaveLength(2);
		// Nothing left to do at the next start.
		expect(await repairGiantGeometries()).toBe(0);
	});

	it('splits the line of a route when it also carries recorded points', async () => {
		db.exec('INSERT INTO routes (id, line_id) VALUES (9, 1)');
		db.exec("INSERT INTO tracks (id, line_id, settings, data) VALUES (7, 1, '{}', '{}')");
		addLine(1, POINTS);
		addPoints('track_points', 10);

		await repairGiantGeometries();

		expect(readParts()).toHaveLength(3);
	});

	it.each([LINE_MAX_POINTS + 1, POINTS])(
		'has nothing left to do at the next start (%i points)',
		async (count) => {
			addLine(1, count);

			expect(await repairGiantGeometries()).toBe(1);
			const parts = readParts();
			expect(await repairGiantGeometries()).toBe(0);
			expect(readParts()).toEqual(parts);
		}
	);

	it('leaves lines within the limit alone', async () => {
		addLine(1, LINE_MAX_POINTS);

		expect(await repairGiantGeometries()).toBe(0);
		expect(all('SELECT title FROM lines')).toHaveLength(1);
	});
});
