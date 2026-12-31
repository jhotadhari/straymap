/**
 * A release must not be made while the property for test builds is set.
 */

/**
 * External dependencies
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

const { findTestCommandsProperty } = require('../../../scripts/checkTestCommands/property');

let root: string;
let gradleHome: string;

const write = (file: string, content: string) => {
	fs.mkdirSync(path.dirname(file), { recursive: true });
	fs.writeFileSync(file, content);
};
const find = (env: Record<string, string> = {}) =>
	findTestCommandsProperty({ root, env: { GRADLE_USER_HOME: gradleHome, ...env } });

beforeEach(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-'));
	gradleHome = path.join(root, 'home');
});

afterEach(() => {
	fs.rmSync(root, { recursive: true, force: true });
});

it('finds nothing in a normal checkout', () => {
	write(path.join(root, 'android/gradle.properties'), 'a=1\n# straymapTestCommands=true\n');
	expect(find()).toBeNull();
});

it.each([
	['android/gradle.properties', 'straymapTestCommands=true'],
	['home/gradle.properties', 'straymapTestCommands = TRUE'],
])('finds it in %s', (file, line) => {
	write(path.join(root, file), `a=1\n${line}\n`);
	expect(find()).toContain('gradle.properties');
});

it('finds it in the environment', () => {
	expect(find({ ORG_GRADLE_PROJECT_straymapTestCommands: 'true' })).toContain(
		'ORG_GRADLE_PROJECT_straymapTestCommands'
	);
});

it('stops the release configuration', () => {
	const name = 'ORG_GRADLE_PROJECT_straymapTestCommands';
	const before = process.env[name];
	process.env[name] = 'true';
	try {
		expect(() => jest.isolateModules(() => require('../../../release.config'))).toThrow(
			'No release with test commands'
		);
	} finally {
		if (undefined === before) {
			delete process.env[name];
		} else {
			process.env[name] = before;
		}
	}
});

it('ignores spaces around the value, as Gradle does', () => {
	expect(find({ ORG_GRADLE_PROJECT_straymapTestCommands: ' true ' })).not.toBeNull();
});

it('allows it when switched off', () => {
	write(path.join(root, 'android/gradle.properties'), 'straymapTestCommands=false\n');
	expect(find({ ORG_GRADLE_PROJECT_straymapTestCommands: 'false' })).toBeNull();
});
