/**
 * The list of maps and its states, with a recorded listing.
 */

/**
 * External dependencies
 */
import fs from 'fs';
import path from 'path';

/**
 * Internal dependencies
 */
import {
	fetchFiles,
	getMapRequest,
	getThemeState,
	getEntries,
	getEntryState,
	searchEntries,
	shippedFiles,
} from '../downloads/catalog';
import { FOLDERS, selectFiles } from '../downloads/files';
import { THEMES } from '../downloads/themes';

const listing = fs.readFileSync(
	path.join(__dirname, '../../downloads/__fixtures__/listing.html'),
	'utf8'
);

const andorra = () =>
	getEntries('maps', shippedFiles).find(({ job }) => job.id === 'mapsV5/europe/Andorra.zip')!;

const MAP = '/media/mapfiles/Andorra_oam.osm.map';

describe('the download list', () => {
	it.each(FOLDERS)('ships files for $key', ({ key }) => {
		expect(shippedFiles[key]!.length).toBeGreaterThan(0);
	});

	it('has the address and the unpacked name of a map', () => {
		expect(andorra()).toMatchObject({
			installedName: 'Andorra_oam.osm.map',
			job: {
				url: 'https://ftp.gwdg.de/pub/misc/openstreetmap/openandromaps/mapsV5/europe/Andorra.zip',
				kind: 'zip',
				folder: 'mapfiles',
				category: 'map',
			},
		});
	});

	it('offers the zip of a world map where there is one', () => {
		const file = (name: string) => ({ name, date: '', size: 1 });
		expect(
			selectFiles(
				'world',
				[
					'a.mbtiles',
					'a.zip',
					'b.mbtiles',
					'b.sqlitedb',
				].map(file)
			).map(({ name }) => name)
		).toEqual(['a.zip', 'b.mbtiles']);
	});

	it('finds by all words, in any order', () => {
		const entries = getEntries('maps', shippedFiles);
		expect(searchEntries(entries, 'west alps').map(({ job }) => job.title)).toEqual([
			'Alps-West',
		]);
		expect(searchEntries(entries, '')).toHaveLength(entries.length);
	});

	it('tells the state of an entry', () => {
		const entry = andorra();
		const record = { job: entry.job, paths: [MAP] };
		const item = { job: entry.job, volume: '/media', status: 'queued' as const };

		expect(getEntryState(entry, { existingPaths: [] })).toBe('notInstalled');
		expect(getEntryState(entry, { item, record, existingPaths: [MAP] })).toBe('downloading');
		expect(getEntryState(entry, { record, existingPaths: [MAP] })).toBe('installed');
		expect(
			getEntryState(entry, {
				record: { ...record, job: { ...entry.job, date: '2020-01-01T00:00' } },
				existingPaths: [MAP],
			})
		).toBe('newer');
		// Deleted afterwards.
		expect(getEntryState(entry, { record, existingPaths: [] })).toBe('notInstalled');
		// Copied there by hand.
		expect(getEntryState(entry, { existingPaths: [MAP] })).toBe('installed');
	});

	it('refreshes size and date from the server', async () => {
		const files = await fetchFiles('maps', async (url) =>
			url.endsWith('/europe/') ? listing : ''
		);

		expect(files.europe!.find(({ name }) => name === 'Andorra.zip')!.size).toBe(28196776);
		// An empty listing keeps what is shipped.
		expect(files.germany).toBe(shippedFiles.germany);
	});

	it('keeps the shipped values without a connection', async () => {
		const fetchText = jest.fn().mockRejectedValue(new Error('offline'));

		await expect(fetchFiles('maps', fetchText)).resolves.toEqual(shippedFiles);
		expect(fetchText).toHaveBeenCalledTimes(1);
	});
});

describe('a map with the Elevate theme', () => {
	const map = andorra().job;
	const [theme] = getEntries('theme', shippedFiles);
	const ids = (jobs: { id: string }[]) => jobs.map(({ id }) => id);

	it('downloads the theme first, and counts both', () => {
		const request = getMapRequest(map, theme, 'notInstalled');

		expect(ids(request.jobs)).toEqual([theme!.job.id, map.id]);
		expect(request.title).toBe(map.title);
		expect(request.size).toBe(map.size + theme!.job.size);
		expect(request.neededBytes).toBeGreaterThan(map.size + theme!.job.size);
	});

	it.each([
		'installed',
		'downloading',
		'newer',
	] as const)('leaves out a theme that is %s', (state) => {
		expect(ids(getMapRequest(map, theme, state).jobs)).toEqual([map.id]);
	});

	it('is just the map without the tick', () => {
		expect(ids(getMapRequest(map, undefined, 'notInstalled').jobs)).toEqual([map.id]);
	});
});

describe('the theme list', () => {
	const other = {
		name: 'Other',
		mainFile: 'Other.xml',
		author: 'Someone',
		licence: 'CC BY-NC-SA 4.0',
		licenceUrl: 'https://example.org/licence',
		linkUrl: 'https://example.org/project',
		file: { url: 'https://example.org/releases/Other.zip', size: 5, date: '2027-01-01T00:00' },
	};
	const entries = getEntries('theme', shippedFiles, [...THEMES, other]);

	it('holds themes from different servers', () => {
		expect(entries.map(({ job }) => job.title)).toEqual(['Elevate', 'Other']);
		expect(entries[1]).toMatchObject({
			installedName: 'Other.xml',
			job: {
				id: 'themes/Other',
				url: other.file.url,
				folder: 'mapstyles',
				category: 'theme',
				mainFile: 'Other.xml',
			},
		});
	});

	it('has author, licence and link for each', () => {
		expect(entries.map(({ theme }) => theme?.author)).toEqual([
			'Tobias Kühn, OpenAndroMaps',
			'Someone',
		]);
		for (const { theme } of entries) {
			expect(theme?.licence).toBeTruthy();
			expect(theme?.licenceUrl).toMatch(/^https:/);
			expect(theme?.linkUrl).toMatch(/^https:/);
		}
	});
});

describe('the theme that comes with a map', () => {
	const [theme] = getEntries('theme', shippedFiles);
	const item = (status: 'interrupted' | 'failed' | 'queued') => ({
		job: theme!.job,
		volume: '/media',
		status,
	});

	it.each(['interrupted', 'failed'] as const)('is tried again when %s', (status) => {
		expect(getThemeState(theme!, { item: item(status), existingPaths: [] })).toBe(
			'notInstalled'
		);
	});

	it('is left alone while it waits, or when it is there', () => {
		expect(getThemeState(theme!, { item: item('queued'), existingPaths: [] })).toBe(
			'downloading'
		);
		expect(getThemeState(theme!, { existingPaths: ['/media/mapstyles/Elevate.xml'] })).toBe(
			'installed'
		);
	});
});
