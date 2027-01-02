/**
 * Runs the deletion of lines and its migration against a real SQLite
 * database (node:sqlite), with the tables of the real migrations.
 */

/**
 * External dependencies
 */
import { readFileSync } from 'fs';
import path from 'path';
import { drizzle } from 'drizzle-orm/op-sqlite';

/**
 * Internal dependencies
 */
import { dbConnection } from '../../dbLoader/DBConnection';
import { queryTrackPointsStats } from '../../trackRecording/db/queryFns';
import { deleteLine, deleteLines } from '../db/actionsLine';
import { deleteRouteAndLine } from '../../routing/db/actionsRoute';

// Jest strips the `node:` prefix of core modules, and `sqlite` only exists
// with it — so load it around Jest's module system.
const { DatabaseSync } = (process as any).getBuiltinModule('node:sqlite');

const TABLES = [
	'lines',
	'tracks',
	'track_points',
	'line_points',
	'tags_to_lines',
];

describe('deleting lines', () => {
	const original = { op: dbConnection.op, drizzle: dbConnection.drizzle };
	let db: any;
	/** Makes the matching statement fail. */
	let failOn: RegExp | null;

	const migrateWith = (name: string) =>
		readFileSync(path.join(__dirname, '../../../../drizzle', name), 'utf8')
			.split('--> statement-breakpoint')
			.forEach((statement) => db.exec(statement));

	/** A line with a tag, a track with two points, and two points of an import. */
	const addLine = (id: number) =>
		db.exec(`
			INSERT INTO lines (id, geometry) VALUES (${id}, 'x');
			INSERT INTO tracks (id, line_id) VALUES (${id * 10}, ${id});
			INSERT INTO track_points (track_id, line_id, point_index, timestamp, elevation_source)
				VALUES (${id * 10}, ${id}, 0, 1000, 'gnss'), (${id * 10}, ${id}, 1, 3000, 'gnss');
			INSERT INTO line_points (line_id, point_index, timestamp) VALUES (${id}, 0, 1), (${id}, 1, 2);
			INSERT INTO tags_to_lines (tag_id, line_id) VALUES (1, ${id});
		`);

	/** Number of rows per table that belong to a line, in the order of TABLES. */
	const rowsOf = (id: number) =>
		TABLES.map(
			(table) =>
				db
					.prepare(
						`SELECT count(*) AS n FROM ${table} WHERE ${table === 'lines' ? 'id' : 'line_id'} = ?`
					)
					.get(id).n
		);
	const total = () =>
		TABLES.map((table) => db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n);

	const ALL_ROWS = [
		1,
		1,
		2,
		2,
		1,
	];
	const NO_ROWS = [
		0,
		0,
		0,
		0,
		0,
	];

	beforeEach(() => {
		failOn = null;
		db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
		// Without 0001: it only moves the geometry to SpatiaLite.
		migrateWith('0000_elite_katie_power.sql');
		migrateWith('0002_puzzling_garia.sql');
		migrateWith('0003_sourcePathIndex.sql');
		migrateWith('0004_mushy_maginty.sql');
		db.exec("INSERT INTO tags (id, label) VALUES (1, 'recorded')");
		const execute = async (sql: string, params: unknown[] = []) => {
			if (failOn?.test(sql)) {
				throw new Error('disk full');
			}
			return { rows: db.prepare(sql).all(...params), rowsAffected: 0 };
		};
		const op = {
			execute,
			// Same contract as op-sqlite: commit when the callback
			// resolves, roll back and reject when it rejects.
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
	});

	afterEach(() => {
		db.close();
		jest.restoreAllMocks();
		Object.assign(dbConnection, original);
	});

	it.each([false, true])(
		'deletes everything that belongs to the line, foreign keys on: %s',
		async (foreignKeys) => {
			db.exec(`PRAGMA foreign_keys = ${foreignKeys ? 'ON' : 'OFF'}`);
			[
				1,
				2,
				3,
				4,
			].forEach(addLine);

			await deleteLine(1);
			await deleteLines([2, 3]);

			expect(
				[
					1,
					2,
					3,
				].map(rowsOf)
			).toEqual([
				NO_ROWS,
				NO_ROWS,
				NO_ROWS,
			]);
			expect(rowsOf(4)).toEqual(ALL_ROWS);
			expect(total()).toEqual(ALL_ROWS);
		}
	);

	it('deletes nothing when one table fails', async () => {
		jest.spyOn(console, 'error').mockImplementation(() => {});
		addLine(1);
		failOn = /delete from "lines"/i;

		await expect(deleteLines([1])).rejects.toThrow('disk full');

		expect(rowsOf(1)).toEqual(ALL_ROWS);
	});

	/** A route with two waypoints and the line `id`. */
	const addRoute = (id: number) =>
		db.exec(`
			INSERT INTO routes (id, line_id, profile) VALUES (${id}, ${id}, '{}');
			INSERT INTO routing_points (geometry, route_id) VALUES ('x', ${id}), ('x', ${id});
		`);
	const routeRows = () =>
		['routes', 'routing_points'].map(
			(table) => db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n
		);

	it('deletes a route with its line, with foreign keys on', async () => {
		db.exec('PRAGMA foreign_keys = ON');
		addLine(1);
		addRoute(1);

		await deleteRouteAndLine(1, 1);

		expect(routeRows()).toEqual([0, 0]);
		expect(total()).toEqual(NO_ROWS);
	});

	it('keeps the route when its line can’t be deleted', async () => {
		jest.spyOn(console, 'error').mockImplementation(() => {});
		addLine(1);
		addRoute(1);
		failOn = /delete from "lines"/i;

		await expect(deleteRouteAndLine(1, 1)).rejects.toThrow('disk full');

		expect(routeRows()).toEqual([1, 2]);
		expect(rowsOf(1)).toEqual(ALL_ROWS);
	});

	it('the migration removes what deleted lines left behind, and nothing else', () => {
		[
			1,
			2,
			3,
		].forEach(addLine);
		db.exec('DELETE FROM lines WHERE id IN (1, 2)');
		// As foreign keys leave it.
		db.exec('UPDATE tracks SET line_id = NULL WHERE line_id = 2');

		migrateWith('0005_vengeful_thena.sql');

		expect(rowsOf(3)).toEqual(ALL_ROWS);
		expect(total()).toEqual(ALL_ROWS);
	});

	it('the statistics of a recording use the index, without sorting', async () => {
		migrateWith('0005_vengeful_thena.sql');
		addLine(1);
		const execute = jest.spyOn(db, 'prepare');

		expect(await queryTrackPointsStats(1)).toMatchObject({ count: 2, movingDurationMs: 2000 });

		const sql = execute.mock.calls.map(([query]) => query as string).pop()!;
		const plan = db
			.prepare(`EXPLAIN QUERY PLAN ${sql}`)
			.all(1, 1)
			.map(({ detail }: { detail: string }) => detail)
			.join('\n');
		expect(plan).toContain('USING INDEX track_points_line_id_point_index_idx');
		expect(plan).not.toContain('TEMP B-TREE');
	});
});
