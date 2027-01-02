/**
 * A release must not be made with packages which don't fit together, or which
 * come from a local folder.
 */

/**
 * External dependencies
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

const { findPackageProblems } = require('../scripts/checkPackages/check');

const WRAPPER = 'react-native-mapsforge-vtm';
const EXT = 'react-native-mapsforge-vtm-ext-path-color-ramp';

let root: string;

beforeEach(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), 'packages-'));
});

afterEach(() => {
	fs.rmSync(root, { recursive: true, force: true });
});

const write = (file: string, content: object) => {
	fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
	fs.writeFileSync(path.join(root, file), JSON.stringify(content));
};
const install = (name: string, version: string, more: object = {}) =>
	write(`node_modules/${name}/package.json`, { name, version, ...more });

/** straymap with the wrapper and an extension which accepts `range` of it. */
const setUp = (wrapper: string, range: string, spec = `^${wrapper}`) => {
	write('package.json', { dependencies: { [WRAPPER]: spec, [EXT]: '^0.3.0' } });
	install(WRAPPER, wrapper);
	install(EXT, '0.3.0', { peerDependencies: { [WRAPPER]: range, react: '^1.0.0' } });
};
const find = (): string[] => findPackageProblems({ root });

it('accepts packages from npm which fit together', () => {
	setUp('0.10.0', '^0.10.0');
	expect(find()).toEqual([]);
});

it('stops for a wrapper which its extension does not allow', () => {
	setUp('0.10.0', '^0.9.0');
	expect(find()).toEqual([
		expect.stringContaining(`${EXT} 0.3.0 needs ${WRAPPER} ^0.9.0, but 0.10.0 is installed`),
	]);
});

it.each(['file:.yalc/x', 'link:../x', 'portal:../x'])('stops for %s', (spec) => {
	setUp('0.10.0', '^0.10.0', spec);
	expect(find()).toEqual([expect.stringContaining(`${WRAPPER} in dependencies`)]);
});

it('stops for a local folder in devDependencies', () => {
	write('package.json', { devDependencies: { other: 'file:../other' } });
	expect(find()).toEqual([expect.stringContaining('other in devDependencies')]);
});

it.each([
	['0.11.0-beta.2', '^0.11.0-beta.1', true],
	['0.11.0', '^0.11.0-beta.1', true],
	['0.11.0-beta.1', '^0.11.0', false],
	['0.11.1-beta.1', '^0.11.0', false],
])('takes the pre-release %s for %s as npm does: %s', (version, range, fits) => {
	setUp(version, range);
	expect(find()).toHaveLength(fits ? 0 : 1);
});

it('stops for a missing peer, unless it is optional', () => {
	write('package.json', { dependencies: { [EXT]: '^0.3.0' } });
	const peers = { peerDependencies: { [WRAPPER]: '^0.10.0' } };
	install(EXT, '0.3.0', peers);
	expect(find()).toEqual([expect.stringContaining(`${WRAPPER} ^0.10.0, which is not installed`)]);

	install(EXT, '0.3.0', { ...peers, peerDependenciesMeta: { [WRAPPER]: { optional: true } } });
	expect(find()).toEqual([]);
});

it('stops when an own package is not installed', () => {
	write('package.json', { dependencies: { [WRAPPER]: '^0.10.0' } });
	expect(find()).toEqual([`${WRAPPER} is not installed. Run yarn install.`]);
});
