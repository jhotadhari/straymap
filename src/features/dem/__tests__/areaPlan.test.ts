/**
 * The steps to what is there and what is missing, and the shared listing.
 */

/**
 * Internal dependencies
 */
import { comparePlan, planForArea, Status } from '../downloads/areaPlan';
import { holdTileFiles, readTileFiles } from '../tileFiles';
import { getTiles, getTileName } from '../downloads/tiles';
import { FsModule } from '../../../nativeModules';

jest.mock('../../../nativeModules', () => ({
	FsModule: { listFileSizes: jest.fn(), getListedCount: jest.fn() },
}));

const listFileSizes = FsModule.listFileSizes as jest.Mock;

const sizes = new Map([['N47E011', 1000]]);

describe('planForArea', () => {
	const run = (options: Partial<Parameters<typeof planForArea>[0]> = {}) => {
		const statuses: Status[] = [];
		const result = planForArea({
			getAreas: async (onProgress) => {
				onProgress(1, 2);
				onProgress(2, 2);
				return [
					[
						11.1,
						47.1,
						11.2,
						47.2,
					],
				];
			},
			listFiles: async (onFound) => {
				onFound(1200);
				return [];
			},
			sizes,
			onStatus: (status) => statuses.push(status),
			isCurrent: () => true,
			...options,
		});
		return { statuses, result };
	};

	it('says what it does, with numbers', async () => {
		const { statuses, result } = run();

		await expect(result).resolves.toMatchObject({
			missing: { tiles: [{ tile: 'N47E011' }] },
		});
		expect(statuses).toEqual([
			{ step: 'maps', done: 1, total: 2 },
			{ step: 'maps', done: 2, total: 2 },
			{ step: 'files', found: 0 },
			{ step: 'files', found: 1200 },
			{ step: 'compare' },
		]);
	});

	it('knows when there is no area, and reads nothing then', async () => {
		const listFiles = jest.fn();
		await expect(run({ getAreas: async () => [], listFiles }).result).resolves.toBe('noArea');
		expect(listFiles).not.toHaveBeenCalled();
	});

	it('gives nothing once the dialog is closed or the choice changed', async () => {
		let isCurrent = true;
		const { statuses, result } = run({
			isCurrent: () => isCurrent,
			listFiles: async (onFound) => {
				isCurrent = false;
				onFound(5);
				return [];
			},
		});

		await expect(result).resolves.toBeUndefined();
		expect(statuses.at(-1)).toEqual({ step: 'files', found: 0 });
	});

	it('compares thousands of files with a whole continent quickly', () => {
		const files = getTiles([
			0,
			0,
			100,
			50,
		]).map((tile) => `/dem/${tile}.hgt`);
		const areas = [
			[
				-180,
				-90,
				180,
				90,
			],
		];
		const all = new Map(getTiles(areas[0]!).map((tile): [string, number] => [tile, 1000]));
		expect(files).toHaveLength(5000);
		expect(getTileName(0, 0)).toBe('N00E000');

		const start = Date.now();
		const plan = comparePlan(areas, files, all);

		expect(Date.now() - start).toBeLessThan(1000);
		expect(plan.present.tiles).toHaveLength(5000);
		expect(plan.missing.tiles).toHaveLength(360 * 180 - 5000);
	});
});

describe('the listing of elevation files', () => {
	beforeEach(() => {
		listFileSizes.mockReset();
		listFileSizes.mockResolvedValue({ paths: ['/dem/N47E011.hgt'], sizes: [10] });
	});

	it('is read once while something shows it, and again after a download', async () => {
		const releasePage = holdTileFiles();
		const releaseDialog = holdTileFiles();

		await expect(readTileFiles(['/dem'], 0)).resolves.toEqual([
			{ name: '/dem/N47E011.hgt', size: 10 },
		]);
		await readTileFiles(['/dem'], 0);
		releaseDialog();
		await readTileFiles(['/dem'], 0);
		expect(listFileSizes).toHaveBeenCalledTimes(1);

		await readTileFiles(['/dem'], 1);
		expect(listFileSizes).toHaveBeenCalledTimes(2);
		releasePage();
	});

	it('is read again when it was closed in between', async () => {
		let release = holdTileFiles();
		await readTileFiles(['/dem'], 0);
		release();
		release = holdTileFiles();
		await readTileFiles(['/dem'], 0);
		release();

		expect(listFileSizes).toHaveBeenCalledTimes(2);
	});

	it('is tried again after a failure', async () => {
		listFileSizes.mockRejectedValueOnce(new Error('no'));
		const release = holdTileFiles();

		await expect(readTileFiles(['/dem'], 0)).rejects.toThrow('no');
		await expect(readTileFiles(['/dem'], 0)).resolves.toHaveLength(1);
		release();
	});
});
