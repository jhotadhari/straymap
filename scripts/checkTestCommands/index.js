#!/usr/bin/env node
/**
 * Builds the JavaScript bundle of a normal and of a test build and checks that
 * only the test build contains the test commands. Needs no Gradle and no
 * running Metro.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.resolve(__dirname, '../..');

/** Strings which only the test commands have. */
const MARKERS = ['STRAYMAP-TEST', 'straymaptest'];

const bundle = (entry, dir) => {
	const output = path.join(dir, `${entry}.bundle`);
	execFileSync(
		process.execPath,
		[
			require.resolve('react-native/cli.js'),
			'bundle',
			'--platform',
			'android',
			'--dev',
			'false',
			'--entry-file',
			entry,
			'--bundle-output',
			output,
			'--assets-dest',
			path.join(dir, `${entry}.assets`),
		],
		{ cwd: root, stdio: 'inherit' }
	);
	return fs.readFileSync(output, 'utf8');
};

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'straymap-bundles-'));
try {
	const normal = bundle('index.js', dir);
	const test = bundle('indexTestCommands.js', dir);
	const errors = MARKERS.flatMap((marker) => [
		...(normal.includes(marker) ? [`the normal bundle contains "${marker}"`] : []),
		...(test.includes(marker) ? [] : [`the test bundle lacks "${marker}"`]),
	]);
	if (errors.length) {
		console.error(errors.join('\n'));
		process.exitCode = 1;
	} else {
		console.log('OK: only the test bundle contains the test commands.');
	}
} finally {
	fs.rmSync(dir, { recursive: true, force: true });
}
