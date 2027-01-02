const fs = require('fs');
const path = require('path');

// semver as release-kit has it, so straymap needs no dependency of its own for this.
const semver = require(
	require.resolve('semver', {
		paths: [path.dirname(require.resolve('@jhotadhari/release-kit/package.json'))],
	})
);

/** Packages which are maintained together with straymap. */
const OWN =
	/^(react-native-mapsforge-vtm(-ext-.+)?|react-native-brouter|react-native-hardwarekey-event|@jhotadhari\/.+)$/;

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

/**
 * Why this checkout must not be released, as one message per problem: a package
 * which comes from a local folder, or own packages which don't fit together.
 */
const findPackageProblems = ({ root = path.resolve(__dirname, '../..') } = {}) => {
	const manifest = readJson(path.join(root, 'package.json'));
	const problems = [];
	const names = [];

	['dependencies', 'devDependencies'].forEach((field) => {
		Object.entries(manifest[field] ?? {}).forEach(([name, spec]) => {
			names.push(name);
			if (/^(file|link|portal):/.test(spec)) {
				problems.push(
					`${name} in ${field} comes from a local folder (${spec}). ` +
						`Put a version from npm into package.json (with yalc first: yalc remove ${name}) and run yarn install.`
				);
			}
		});
	});

	const installed = (name) => {
		const file = path.join(root, 'node_modules', name, 'package.json');
		return fs.existsSync(file) ? readJson(file) : null;
	};

	names
		.filter((name) => OWN.test(name))
		.forEach((name) => {
			const pkg = installed(name);
			if (!pkg) {
				problems.push(`${name} is not installed. Run yarn install.`);
				return;
			}
			Object.entries(pkg.peerDependencies ?? {})
				.filter(([peer]) => OWN.test(peer))
				.forEach(([peer, range]) => {
					const needs = `${name} ${pkg.version} needs ${peer} ${range}`;
					const found = installed(peer);
					if (!found) {
						if (!pkg.peerDependenciesMeta?.[peer]?.optional) {
							problems.push(
								`${needs}, which is not installed. Add it to package.json and run yarn install.`
							);
						}
					} else if (!semver.satisfies(found.version, range)) {
						problems.push(
							`${needs}, but ${found.version} is installed. ` +
								`Change the version of ${name} or of ${peer} in package.json so that they fit, and run yarn install.`
						);
					}
				});
		});

	return problems;
};

module.exports = { findPackageProblems };
