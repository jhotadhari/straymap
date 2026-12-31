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
	getEntries,
	getEntryState,
	searchEntries,
	shippedFiles,
} from '../downloads/catalog';
import { FOLDERS, selectFiles } from '../downloads/files';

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
