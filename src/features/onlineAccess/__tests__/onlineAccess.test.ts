// jest.setup.js replaces the registry with a stub.
jest.unmock('../../FeatureRegistry');

// react-native-paper-dates bundles ESM deps that jest doesn't transform.
jest.mock('react-native-paper-dates', () => ({
	DatePickerInput: () => null,
	DatePickerModal: () => null,
	registerTranslation: () => {},
}));

/**
 * External dependencies
 */
import fs from 'fs';
import path from 'path';
import { get, mapValues } from 'lodash-es';

/**
 * Internal dependencies
 */
import features from '../../index';
import { FeatureRegistry } from '../../FeatureRegistry';
import { buildPrivacyTable, replacePrivacyTable } from '../privacyTable';
import { findUndeclaredUrls, getRedirectHosts } from '../utils';
import { getEntries, shippedFiles } from '../../baseMap/downloads/catalog';
import type { OnlineAccessEntry } from '../types';

const root = path.resolve(__dirname, '../../../..');
const featuresDir = path.join(root, 'src/features');

const registry = new FeatureRegistry();
registry.registerAll(features);
const entries = registry.getOnlineAccess();

const languages = [
	'en',
	'de',
	'es',
	'pt',
];
const textsOf = (language: string) =>
	mapValues(features, ({ translation }) => translation[language]);

const entry = (server: string | null): OnlineAccessEntry => ({
	key: 'a',
	purpose: 'purpose',
	server,
	when: 'tap',
	sends: 'sends',
});

describe('the online access entries', () => {
	it('include every entry file of a feature', () => {
		const declared = fs
			.readdirSync(featuresDir)
			.map((dir) => path.join(featuresDir, dir, 'onlineAccess.ts'))
			.filter((file) => fs.existsSync(file))
			.flatMap((file) => require(file).default as OnlineAccessEntry[]);

		expect(declared.length).toBeGreaterThan(0);
		expect(entries).toEqual(expect.arrayContaining(declared));
		expect(entries).toHaveLength(declared.length);
	});

	it.each(languages)('have their texts in %s', (language) => {
		const texts = textsOf(language);
		for (const { purpose, sends, when } of entries) {
			for (const key of [
				purpose,
				sends,
				`onlineAccess.when.${when}`,
			]) {
				expect([key, typeof get(texts, key)]).toEqual([key, 'string']);
			}
		}
	});

	it('are in the table of PRIVACY.md (`yarn onlineAccessTable`)', () => {
		const texts = textsOf('en');
		const markdown = fs.readFileSync(path.join(root, 'PRIVACY.md'), 'utf8');
		const table = buildPrivacyTable(entries, (key) => get(texts, key));

		expect(markdown).toBe(replacePrivacyTable(markdown, table));
	});
});

describe('findUndeclaredUrls', () => {
	const declared = [entry('example.org'), entry(null)];

	it('accepts https addresses of declared servers', () => {
		expect(findUndeclaredUrls(['https://example.org/a/b.zip'], declared)).toEqual([]);
	});

	it.each([
		'https://other.org/a.zip',
		'https://example.org.other.org/a.zip',
		'https://example.org@other.org/a.zip',
		'http://example.org/a.zip',
		'example.org/a.zip',
	])('refuses %s', (url) => {
		expect(findUndeclaredUrls([url], declared)).toEqual([url]);
	});
});

describe('download sources', () => {
	const featuresWithSources = fs
		.readdirSync(featuresDir)
		.filter((dir) => fs.existsSync(path.join(featuresDir, dir, 'downloads/sources.json')));

	it('include those of baseMap and dem', () => {
		expect(featuresWithSources).toEqual(['baseMap', 'dem']);
	});

	it.each(featuresWithSources)('of %s only use servers that it declares', (dir) => {
		const { server } = require(path.join(featuresDir, dir, 'downloads/sources.json'));

		expect(findUndeclaredUrls([server], features[dir]!.onlineAccess ?? [])).toEqual([]);
	});
});

describe('download files', () => {
	it.each([
		'maps',
		'world',
		'theme',
	] as const)('of the %s list are all on declared servers', (list) => {
		const urls = getEntries(list, shippedFiles).map(({ job }) => job.url);

		expect(urls.length).toBeGreaterThan(0);
		expect(findUndeclaredUrls(urls, features.baseMap!.onlineAccess ?? [])).toEqual([]);
	});
});

describe('redirects', () => {
	const declared = [{ ...entry('example.org'), redirectsTo: ['files.example.net'] }, entry(null)];

	it('are allowed to what the entry of the server declares', () => {
		expect(getRedirectHosts('https://example.org/a.zip', declared)).toEqual([
			'files.example.net',
		]);
	});

	it('are not allowed for other servers', () => {
		expect(getRedirectHosts('https://other.org/a.zip', declared)).toEqual([]);
	});

	it('are in the privacy table', () => {
		const table = buildPrivacyTable(declared, (key) => key);

		expect(table).toContain('`example.org` (onlineAccess.passesOnTo `files.example.net`)');
	});
});

describe('privacy table', () => {
	const t = (key: string) => (key === 'purpose' ? 'a | b' : key);

	it('has a row per entry and escapes pipes', () => {
		const table = buildPrivacyTable([entry('example.org'), entry(null)], t);

		expect(table.split('\n')).toHaveLength(4);
		expect(table).toContain('| a \\| b | `example.org` |');
		expect(table).toContain('onlineAccess.serverYours');
	});

	it('refuses a file without the markers', () => {
		expect(() => replacePrivacyTable('# Privacy', 'table')).toThrow('Missing');
	});
});
