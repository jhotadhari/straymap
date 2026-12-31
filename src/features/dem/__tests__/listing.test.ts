/**
 * The listings of the elevation server, recorded.
 */

/**
 * External dependencies
 */
import fs from 'fs';
import path from 'path';

/**
 * Internal dependencies
 */
import { parseFolders, parseTiles } from '../downloads/listing';

const html = fs.readFileSync(path.join(__dirname, '../__fixtures__/folder.html'), 'utf8');

describe('the elevation listings', () => {
	it('give the tiles with their size in KiB', () => {
		expect(parseTiles(html)).toEqual(
			expect.arrayContaining([
				{ tile: 'N47E000', kib: 963 },
				{ tile: 'N47E002', kib: 1024 },
			])
		);
		expect(parseTiles(html).every(({ tile }) => tile.startsWith('N47E'))).toBe(true);
	});

	it('name the folders of the latitudes', () => {
		expect(
			parseFolders('<a href="/x/">up</a><a href="N47/">N47/</a><a href="S01/">S01/</a>')
		).toEqual(['N47', 'S01']);
	});
});
