/**
 * External dependencies
 */
import fs from 'fs';
import path from 'path';

/**
 * Internal dependencies
 */
import { parseListing } from '../listing';

const html = fs.readFileSync(path.join(__dirname, '../__fixtures__/listing.html'), 'utf8');

describe('parseListing', () => {
	const files = parseListing(html);

	it('reads name, date and size', () => {
		expect(files).toContainEqual({
			name: 'Andorra.zip',
			date: '2026-12-02T05:59',
			size: 28196776,
		});
	});

	it('takes the name from the link, also when the text is cut off', () => {
		expect(files.at(-1)?.name).toBe("Côte-d'Ivoire_and_a_very_long_name_that_is_cut_off_.zip");
	});

	it('leaves out folders and the parent', () => {
		expect(files.every(({ name }) => name.endsWith('.zip'))).toBe(true);
	});

	it('finds nothing in an error page', () => {
		expect(parseListing('<h1>404 Not Found</h1>')).toEqual([]);
	});
});
