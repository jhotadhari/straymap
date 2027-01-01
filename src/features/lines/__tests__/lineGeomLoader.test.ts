/**
 * What the loader of the lines on the map reads from the database, and what it
 * keeps.
 */

/**
 * External dependencies
 */
import { Position } from 'geojson';

/**
 * Internal dependencies
 */
import { createLineGeomLoader, LineGeomRequest, LoadedLine } from '../db/lineGeomLoader';
import { Area, areasIntersect, getLineArea } from '../utils/lineArea';

const HERE: Area = [
	0,
	0,
	10,
	10,
];
/** Next to HERE, far enough that lines in the middle of HERE are dropped. */
const ELSEWHERE: Area = [
	40,
	0,
	50,
	10,
];
const COARSE = 0.1;
const FINE = 0.01;

const lineAt = (lng: number, lat = 5): Position[] => [
	[lng, lat],
	[lng + 1, lat],
];

describe('createLineGeomLoader', () => {
	let db: Map<number, Position[]>;
	let database: object;
	let requests: LineGeomRequest[];
	/** While set, queries wait for it. They read the data at their start. */
	let gate: Promise<void> | null;
	let loader: ReturnType<typeof createLineGeomLoader>;

	const closeGate = () => {
		let open = () => {};
		gate = new Promise((resolve) => {
			open = () => {
				gate = null;
				resolve();
			};
		});
		return open;
	};
	const idsOf = (lines: LoadedLine[]) => lines.map(({ id }) => id).sort((a, b) => a - b);
	const load = (lineIds: number[], area = HERE, tolerance = COARSE, signal?: AbortSignal) =>
		loader.load({ lineIds, area, tolerance }, signal);
	const flush = () => new Promise((resolve) => setImmediate(resolve));

	beforeEach(() => {
		database = {};
		requests = [];
		gate = null;
		db = new Map([
			[1, lineAt(4)],
			[2, lineAt(6)],
			[3, lineAt(45)],
		]);
		loader = createLineGeomLoader({
			getDatabase: () => database,
			fetchRows: async (request) => {
				requests.push(request);
				const rows = request.lineIds
					.filter(
						(id) => db.has(id) && areasIntersect(getLineArea(db.get(id)!), request.area)
					)
					.map((id) => ({
						id,
						created_at: '2026-01-01 00:00:00',
						// New arrays every time, as from JSON.
						geometry: {
							type: 'LineString' as const,
							coordinates: db.get(id)!.map((coord) => [...coord]),
						},
					}));
				await gate;
				return rows;
			},
		});
	});

	afterEach(() => jest.useRealTimers());

	it('reads only added lines, and nothing for removed ones', async () => {
		const [line] = await load([1]);
		const both = await load([1, 2]);

		expect(idsOf(both)).toEqual([1, 2]);
		expect(both.find(({ id }) => id === 1)).toBe(line);
		expect(requests.map(({ lineIds }) => lineIds)).toEqual([[1], [2]]);

		expect(idsOf(await load([2]))).toEqual([2]);
		expect(requests).toHaveLength(2);
	});

	it('reads only lines that are not there yet for another area', async () => {
		const before = await load([
			1,
			2,
			3,
		]);
		const wider: Area = [
			0,
			0,
			50,
			10,
		];
		const after = await load(
			[
				1,
				2,
				3,
			],
			wider
		);

		expect(idsOf(after)).toEqual([
			1,
			2,
			3,
		]);
		expect(requests[1]).toMatchObject({ lineIds: [3], area: wider });
		before.forEach((line) => expect(after).toContain(line));
	});

	it('reads nothing for a part of the area', async () => {
		await load([1, 2]);
		await load(
			[1, 2],
			[
				2,
				2,
				8,
				8,
			]
		);
		expect(requests).toHaveLength(1);
	});

	it('drops lines far outside the area', async () => {
		const ids = [
			1,
			2,
			3,
		];
		await load(ids);
		expect(idsOf(await load(ids, ELSEWHERE))).toEqual([3]);

		await load(ids);
		expect(requests[2].lineIds).toEqual([1, 2]);
	});

	it('drops them too when the area gets much smaller', async () => {
		const ids = [
			1,
			2,
			3,
		];
		await load(
			ids,
			[
				-180,
				-90,
				180,
				90,
			]
		);
		expect(idsOf(await load(ids))).toEqual([1, 2]);
		expect(requests).toHaveLength(1);
	});

	it('shows the new state after an invalidation, and keeps the lines that are the same', async () => {
		const before = await load([1, 2]);
		db.set(1, lineAt(4, 6));
		loader.invalidate();
		const after = await load([1, 2]);

		const byId = (lines: LoadedLine[], id: number) => lines.find((line) => line.id === id)!;
		expect(byId(after, 1).coordinates).toEqual(lineAt(4, 6));
		expect(byId(after, 2).coordinates).toBe(byId(before, 2).coordinates);

		db.delete(2);
		loader.invalidate();
		expect(idsOf(await load([1, 2]))).toEqual([1]);
	});

	it('notices new elevations', async () => {
		db.set(1, [
			[
				4,
				5,
				0,
			],
			[
				5,
				5,
				0,
			],
		]);
		await load([1]);
		const withElevation = [
			[
				4,
				5,
				100,
			],
			[
				5,
				5,
				200,
			],
		];
		db.set(1, withElevation);
		loader.invalidate();
		expect((await load([1]))[0].coordinates).toEqual(withElevation);
	});

	it('reads again when lines change while the query runs', async () => {
		const open = closeGate();
		const result = load([1]);
		await flush();
		db.set(1, lineAt(4, 7));
		loader.invalidate();
		open();

		expect((await result)[0].coordinates).toEqual(lineAt(4, 7));
		expect(requests).toHaveLength(2);
	});

	it('reads a single changed line with the next load', async () => {
		await load([1, 2]);
		db.set(1, lineAt(4, 7));
		loader.invalidateLine(1);
		const after = await load([1, 2]);

		expect(requests[1].lineIds).toEqual([1]);
		expect(after.find(({ id }) => id === 1)!.coordinates).toEqual(lineAt(4, 7));
		await load([1, 2]);
		expect(requests).toHaveLength(2);
	});

	it('reads a single line again that changed while the query ran', async () => {
		const open = closeGate();
		const result = load([1, 2]);
		await flush();
		loader.invalidateLine(1);
		open();
		expect(idsOf(await result)).toEqual([1, 2]);

		await load([1, 2]);
		expect(requests[1].lineIds).toEqual([1]);
	});

	it('runs one query at a time, and only the newest of those that waited', async () => {
		const open = closeGate();
		const controllers = [
			0,
			1,
			2,
		].map(() => new AbortController());
		const areas = [
			HERE,
			ELSEWHERE,
			[
				20,
				0,
				30,
				10,
			] as Area,
		];
		const results = areas.map((area, i) =>
			load(
				[
					1,
					2,
					3,
				],
				area,
				COARSE,
				controllers[i].signal
			).catch((err: Error) => err)
		);
		// As React Query does when the map moved on.
		controllers[0].abort();
		controllers[1].abort();
		await flush();
		expect(requests).toHaveLength(1);

		open();
		expect(await results[1]).toBeInstanceOf(Error);
		await results[2];
		expect(requests.map(({ area }) => area)).toEqual([areas[0], areas[2]]);
	});

	it('goes on after a failed query', async () => {
		const failing = createLineGeomLoader({
			getDatabase: () => database,
			fetchRows: jest
				.fn()
				.mockRejectedValueOnce(new Error('disk'))
				.mockResolvedValue([
					{ id: 1, geometry: { type: 'LineString', coordinates: lineAt(4) } },
				]),
		});
		const request = { lineIds: [1], area: HERE, tolerance: COARSE };
		await expect(failing.load(request)).rejects.toThrow('disk');
		expect(idsOf(await failing.load(request))).toEqual([1]);
	});

	it('keeps the last tolerance only for a while', async () => {
		jest.useFakeTimers();
		const [coarse] = await load([1]);
		await load([1], HERE, FINE);
		expect((await load([1]))[0]).toBe(coarse);
		expect(requests).toHaveLength(2);

		jest.advanceTimersByTime(60 * 1000);
		await load([1]);
		expect(requests).toHaveLength(2);
		await load([1], HERE, FINE);
		expect(requests).toHaveLength(3);
	});

	it('forgets everything with another database or without a selection', async () => {
		await load([1]);
		database = {};
		db.set(1, lineAt(4, 7));
		expect((await load([1]))[0].coordinates).toEqual(lineAt(4, 7));

		expect(await load([])).toEqual([]);
		await load([1]);
		expect(requests).toHaveLength(3);
	});
});
