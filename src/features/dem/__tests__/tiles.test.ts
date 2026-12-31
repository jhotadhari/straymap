/**
 * Internal dependencies
 */
import { getDemTarget } from '../downloads/target';
import {
	getNeededBytes,
	getPresentTiles,
	getTileName,
	getTiles,
	getTilesOfAreas,
	parseTileList,
	planArea,
	UNPACKED_TILE_BYTES,
} from '../downloads/tiles';

describe('elevation tiles', () => {
	it('are named after their south west corner', () => {
		expect(getTileName(47, 11)).toBe('N47E011');
		expect(getTileName(-17, -67)).toBe('S17W067');
	});

	it('cover an area', () => {
		expect(
			getTiles([
				10.5,
				46.9,
				12,
				47.1,
			])
		).toEqual([
			'N46E010',
			'N46E011',
			'N47E010',
			'N47E011',
		]);
	});

	it('cover a point sized area', () => {
		expect(
			getTiles([
				-67.5,
				-16.5,
				-67.5,
				-16.5,
			])
		).toEqual(['S17W068']);
	});

	it('cover an area across the date line', () => {
		expect(
			getTiles([
				179.5,
				0.5,
				-179.5,
				0.6,
			])
		).toEqual(['N00E179', 'N00W180']);
	});

	it('stay within the world', () => {
		const tiles = getTiles([
			-400,
			-100,
			400,
			100,
		]);
		expect(tiles).toHaveLength(360 * 180);
		expect(tiles).toContain('S90W180');
		expect(tiles).toContain('N89E179');
	});

	it('are not counted twice for maps that overlap', () => {
		expect(
			getTilesOfAreas([
				[
					11.1,
					47.1,
					11.2,
					47.2,
				],
				[
					11.3,
					47.3,
					11.4,
					47.4,
				],
			])
		).toEqual(['N47E011']);
	});

	it('are found in a folder, also in zips', () => {
		expect(
			getPresentTiles([
				'/dem/n47e011.hgt',
				'/dem/E19/S17W067.hgt.zip',
				'/dem/Alps.zip',
				'/dem/N47E012.hgt.part',
			])
		).toEqual(new Set(['N47E011', 'S17W067']));
	});

	it('are planned with what is there and what the server has', () => {
		const sizes = parseTileList({ N47: 'E010:1000,E011:2000' });
		const plan = planArea(
			[
				'N47E010',
				'N47E011',
				'N47E012',
			],
			new Set(['N47E010']),
			sizes
		);

		expect(plan.present).toEqual({ tiles: ['N47E010'], bytes: UNPACKED_TILE_BYTES });
		expect(plan.missing).toEqual({
			tiles: [{ tile: 'N47E011', size: 2000 * 1024 }],
			bytes: 2000 * 1024,
		});
		expect(getNeededBytes(plan)).toBe(UNPACKED_TILE_BYTES + 2000 * 1024);
	});
});

describe('the folder for elevation files', () => {
	const appDirs = { dem: ['/media/dem', '/card/dem'] as `/${string}`[] };

	it('is the chosen one', () => {
		expect(getDemTarget(appDirs, '/card/dem')).toEqual({
			volume: '/card',
			dirs: ['/card/dem'],
			isChosenUnusable: false,
		});
	});

	it('is open while none is chosen', () => {
		expect(getDemTarget(appDirs)).toEqual({
			volume: undefined,
			dirs: appDirs.dem,
			isChosenUnusable: false,
		});
	});

	it('is not a folder picked through Android', () => {
		expect(getDemTarget(appDirs, 'content://tree/dem')).toMatchObject({
			volume: undefined,
			isChosenUnusable: true,
		});
	});
});
