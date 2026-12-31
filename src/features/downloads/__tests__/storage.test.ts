/**
 * Internal dependencies
 */
import { formatBytes, getNeededBytes, getTargetPath, getWarnings, resolveVolume } from '../storage';
import type { DownloadJob } from '../types';

const INTERNAL = '/storage/emulated/0/Android/media/app';
const SD = '/storage/1234-ABCD/Android/media/app';
const GB = 1e9;

const job = {
	url: 'https://example.org/europe/Alps.zip',
	kind: 'zip',
	folder: 'mapfiles',
} as DownloadJob;

describe('storage', () => {
	it('asks for a storage only when there is a choice', () => {
		expect(resolveVolume([INTERNAL])).toBe(INTERNAL);
		expect(resolveVolume([INTERNAL, SD])).toBeUndefined();
		expect(resolveVolume([INTERNAL, SD], SD)).toBe(SD);
		// The card was taken out.
		expect(resolveVolume([INTERNAL, '/storage/other'], SD)).toBeUndefined();
	});

	it('counts the zip and the unpacked map together', () => {
		expect(getNeededBytes({ kind: 'zip', size: 3 * GB })).toBeGreaterThan(6.8 * GB);
		expect(getNeededBytes({ kind: 'file', size: 3 * GB })).toBe(3 * GB);
	});

	it('warns about mobile data and short space', () => {
		expect(getWarnings(GB, 10 * GB, false)).toEqual({
			isMetered: false,
			isSpaceShort: false,
		});
		expect(getWarnings(GB, GB, true)).toEqual({ isMetered: true, isSpaceShort: true });
	});

	it('hides a zip while it is downloaded', () => {
		expect(getTargetPath(INTERNAL, job)).toBe(`${INTERNAL}/mapfiles/.Alps.zip`);
		expect(getTargetPath(INTERNAL, { ...job, kind: 'file' })).toBe(
			`${INTERNAL}/mapfiles/Alps.zip`
		);
	});

	it('formats sizes', () => {
		expect(
			[
				0,
				544064,
				28196776,
				2956822334,
			].map(formatBytes)
		).toEqual([
			'0 B',
			'544 KB',
			'28.2 MB',
			'3.0 GB',
		]);
	});
});
