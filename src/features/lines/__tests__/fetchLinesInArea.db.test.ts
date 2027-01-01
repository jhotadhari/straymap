/**
 * Runs the query for the lines of an area against a real SQLite database
 * (node:sqlite). SpatiaLite isn't available here: its functions and its virtual
 * table `SpatialIndex` are replaced by simple ones, so this checks the SQL
 * around them, not SpatiaLite itself.
 */

/**
 * External dependencies
 */
import { readFileSync } from 'fs';
import path from 'path';
import { drizzle } from 'drizzle-orm/op-sqlite';
import { QueryClient } from '@tanstack/react-query';

/**
 * Internal dependencies
 */
import { dbConnection } from '../../dbLoader/DBConnection';
import { fetchLines } from '../db/fetch';
import { invalidateLineGeomQueries, queryLineGeomsBatch } from '../db/queryFns';
import { Area } from '../utils/lineArea';

// Jest strips the `node:` prefix of core modules, and `sqlite` only exists
// with it — so load it around Jest's module system.
const { DatabaseSync } = (process as any).getBuiltinModule('node:sqlite');

const AREA: Area = [
	0,
	0,
	10,
	10,
];

describe('lines of an area', () => {
	const original = { op: dbConnection.op, drizzle: dbConnection.drizzle };
	let db: any;
	let queries: { sql: string; params: unknown[] }[];

	const addLine = (id: number, lng: number, createdAt: string) => {
		db.prepare('INSERT INTO lines (id, geometry, created_at) VALUES (?, ?, ?)').run(
			id,
			JSON.stringify({
				type: 'LineString',
				coordinates: [
					[lng, 5],
					[lng + 1, 5],
				],
			}),
			createdAt
		);
	};
	/** What the index finds for AREA. */
	const addToIndex = (id: number) =>
		db
			.prepare(
				`INSERT INTO SpatialIndex (ROWID, f_table_name, f_geometry_column, search_frame)
				VALUES (?, 'lines', 'geometry', ?)`
			)
			.run(id, AREA.join(','));

	beforeEach(() => {
		queries = [];
		db = new DatabaseSync(':memory:');
		const migrate = (name: string) =>
			readFileSync(path.join(__dirname, '../../../../drizzle', name), 'utf8')
				.split('--> statement-breakpoint')
				.forEach((statement) => db.exec(statement));
		migrate('0000_elite_katie_power.sql');
		db.exec('CREATE TABLE SpatialIndex (f_table_name, f_geometry_column, search_frame)');
		db.function(
			'BuildMbr',
			(west: number, south: number, east: number, north: number, _srid: number) =>
				[
					west,
					south,
					east,
					north,
				].join(',')
		);
		db.function('MbrIntersects', (geometry: string, mbr: string) => {
			const [
				west,
				,
				east,
			] = mbr.split(',').map(Number);
			const [[from], [to]] = JSON.parse(geometry).coordinates;
			return from <= east && to >= west ? 1 : 0;
		});
		db.function('Simplify', (geometry: string, _tolerance: number) => geometry);
		db.function('AsGeoJSON', (geometry: string) => geometry);

		const run = (sql: string, params: unknown[] = [], asArrays = false) => {
			queries.push({ sql, params });
			const statement = db.prepare(sql);
			// Joined tables have columns of the same name, an object keeps only one.
			statement.setReturnArrays(asArrays);
			return statement.all(...params);
		};
		const op = {
			execute: async (sql: string, params?: unknown[]) => ({ rows: run(sql, params) }),
			executeAsync: async (sql: string, params?: unknown[]) => ({ rows: run(sql, params) }),
			executeRawAsync: async (sql: string, params?: unknown[]) => run(sql, params, true),
		};
		(dbConnection as any).op = op;
		(dbConnection as any).drizzle = drizzle(op as any);

		addLine(1, 4, '2026-01-01 00:00:00');
		addLine(2, 6, '2026-01-02 00:00:00');
		// The index is a bit too generous with this one.
		addLine(3, 10.5, '2026-01-03 00:00:00');
		// Not in the index.
		addLine(4, 5, '2026-01-04 00:00:00');
		[
			1,
			2,
			3,
		].forEach(addToIndex);
	});

	afterEach(() => {
		db.close();
		Object.assign(dbConnection, original);
	});

	it.each([
		['without tags', ['geometry']],
		['with tags', ['geometry', 'tags']],
	])('asks the index and then checks exactly, %s', async (_name, fields) => {
		const lines = await fetchLines({
			lineIds: [
				1,
				3,
				4,
			],
			fieldsInclude: fields as any,
			bbox: AREA,
		});
		expect(lines.map(({ id }) => id)).toEqual([1]);
	});

	it('takes more ids than SQLite takes parameters', async () => {
		const lineIds = Array.from({ length: 40_000 }, (_, i) => i + 1);
		const lines = await fetchLines({ lineIds, fieldsInclude: ['geometry'], bbox: AREA });
		expect(lines.map(({ id }) => id).sort()).toEqual([1, 2]);
		expect(queries[0].params.length).toBeLessThan(50);
	});

	it('reads the batch again after invalidateLineGeomQueries only', async () => {
		const queryKey = [
			'lineGeomsBatch',
			[1, 2],
			0.1,
			AREA,
		] as const;
		const load = () => queryLineGeomsBatch({ queryKey: queryKey as any });

		const before = await load();
		// From the bottom to the top of the map.
		expect(before.map(({ id }) => id)).toEqual([2, 1]);
		await load();
		expect(queries).toHaveLength(1);

		db.exec('DELETE FROM lines WHERE id = 2');
		await invalidateLineGeomQueries(new QueryClient());
		const after = await load();
		expect(after).toHaveLength(1);
		expect(after[0].coordinates).toBe(before[1].coordinates);
	});
});
