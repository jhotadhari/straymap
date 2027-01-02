const { findTestCommandsProperty } = require('./scripts/checkTestCommands/property');

const testCommandsProperty = findTestCommandsProperty();
if (testCommandsProperty) {
	throw new Error(
		`No release with test commands: straymapTestCommands is set in ${testCommandsProperty}.`
	);
}

export default {
	repo: 'https://github.com/jhotadhari/straymap',
	publish: {
		npm: false,
		github: { attachment: false },
	},
	bumpFiles: [
		{ path: 'package.json', type: 'json', key: 'version' },
		{ path: 'android/app/build.gradle', type: 'gradle' },
	],
	versionCode: {
		multiplier: { major: 1_000_000, minor: 10_000, patch: 100 },
		preReleaseOffsets: { alpha: 0, beta: 33, rc: 66 },
	},
	preflight: {
		// With the typecheck, which release-kit has no flag to skip. The integrity check stops
		// when node_modules is older than package.json or yarn.lock.
		typecheck: 'yarn check --integrity && yarn checkPackages && yarn typecheck',
		lint: false,
		test: false,
	},
	// For `release-kit prune-assets`, the last step of .github/workflows/release.yml
	pruneAssets: {
		types: [
			{ name: 'apk', match: /\.apk$/ },
			{
				// Only for uploading to a store, nobody can install it: the newest is enough.
				name: 'aab',
				match: /\.aab$/,
				keep: { newest: 1, minors: 0, previousMajor: false, days: 0 },
			},
		],
	},
};
