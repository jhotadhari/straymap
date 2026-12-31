/**
 * Internal dependencies
 */
import { parseCommandLink } from '../link';

describe('parseCommandLink', () => {
	it('reads the command and its values', () => {
		expect(parseCommandLink('straymaptest://jump?n=3&lng=-73.04&lat=-50.4')).toEqual({
			command: 'jump',
			params: { n: '3', lng: '-73.04', lat: '-50.4' },
		});
		expect(parseCommandLink('straymaptest://state')).toEqual({
			command: 'state',
			params: {},
		});
	});

	it('decodes values', () => {
		const keys = JSON.stringify([{ t: 0, center: [1, 2] }]);
		expect(
			parseCommandLink(`straymaptest://flight?keys=${encodeURIComponent(keys)}`)?.params.keys
		).toBe(keys);
	});

	it('ignores other links', () => {
		expect(parseCommandLink('https://example.org/jump')).toBeNull();
		expect(parseCommandLink('geo:1,2')).toBeNull();
	});

	it('rejects a broken encoding', () => {
		expect(() => parseCommandLink('straymaptest://jump?lng=%E0%A4')).toThrow();
	});
});
