/**
 * Internal dependencies
 */
import { planDownload } from '../plan';
import type { DownloadJob } from '../types';

const INTERNAL = '/storage/emulated/0/media';
const SD = '/storage/1234-ABCD/media';
const job = { kind: 'zip', size: 1e9 } as DownloadJob;

const plan = (options: Partial<Parameters<typeof planDownload>[1]> = {}) =>
	planDownload(job, {
		neverGoOnline: false,
		volumes: [INTERNAL],
		getFreeBytes: async () => 100e9,
		isMetered: async () => false,
		...options,
	});

describe('planDownload', () => {
	it('starts at once when nothing has to be asked', async () => {
		await expect(plan()).resolves.toEqual({ type: 'start', volume: INTERNAL });
	});

	it('does nothing under "Never go online"', async () => {
		const getFreeBytes = jest.fn();
		await expect(plan({ neverGoOnline: true, getFreeBytes })).resolves.toEqual({
			type: 'blocked',
		});
		expect(getFreeBytes).not.toHaveBeenCalled();
	});

	it('asks for the storage once when there is an SD card', async () => {
		await expect(plan({ volumes: [INTERNAL, SD] })).resolves.toMatchObject({
			type: 'chooseVolume',
			volumes: [{ volume: INTERNAL }, { volume: SD }],
		});
		await expect(plan({ volumes: [INTERNAL, SD], chosenVolume: SD })).resolves.toEqual({
			type: 'start',
			volume: SD,
		});
	});

	it.each([
		[{ isMetered: async () => true }, { isMetered: true, isSpaceShort: false }],
		[{ getFreeBytes: async () => 2e9 }, { isMetered: false, isSpaceShort: true }],
	])('asks before the start on mobile data or short space', async (options, warnings) => {
		await expect(plan(options)).resolves.toMatchObject({ type: 'confirm', warnings });
	});
});
