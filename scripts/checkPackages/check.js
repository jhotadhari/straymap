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

/** Paths and local Git repositories. `~1.2` is a version range, `~/x` a path. */
const LOCAL = /^(file:|link:|portal:|git\+file:|\.|\/|~\/)/;

/** As npm does it, but a range without an upper end, such as `*`, takes pre-releases, too. */
const fits = (version, range) => {
	const openEnded = new semver.Range(range).set.every((comparators) =>
		comparators.every(({ operator, value }) => !value || operator.startsWith('>'))
	);
	return semver.satisfies(version, range, { includePrerelease: openEnded });
};

/**
 * Why this checkout must not be released, as one message per problem: a package
 * which doesn't come from a registry or isn't installed as package.json says, or
 * own packages which don't fit together.
 */
const findPackageProblems = ({ root = path.resolve(__dirname, '../..') } = {}) => {
	const manifest = readJson(path.join(root, 'package.json'));
	const problems = [];
	/** Own packages which have to be installed, with the range package.json wants. */
	const wanted = new Map();

	const read = (dir) => {
		const file = path.join(dir, 'package.json');
		return fs.existsSync(file) ? readJson(file) : null;
	};
	const folder = (...parts) => path.join(root, 'node_modules', ...parts);

	[
		'dependencies',
		'devDependencies',
		'optionalDependencies',
		'resolutions',
	].forEach((field) => {
		Object.entries(manifest[field] ?? {}).forEach(([key, spec]) => {
			// A resolution can be written as a path: `**/name` or `parent/name`.
			const name = key.match(/(@[^/]+\/)?[^/]+$/)[0];
			const isOwn = OWN.test(name);
			if (LOCAL.test(spec)) {
				problems.push(
					`${name} in ${field} comes from a local folder (${spec}). ` +
						`Put a version from npm into package.json (with yalc first: yalc remove ${name}) and run yarn install.`
				);
			} else if (isOwn && !semver.validRange(spec)) {
				problems.push(
					`${name} in ${field} is not a version from npm (${spec}). ` +
						`Put a version range into package.json and run yarn install.`
				);
			}
			// A missing optional package is fine. A resolution overrides the range.
			const isNeeded = field === 'dependencies' || field === 'devDependencies';
			if (isOwn && (isNeeded || wanted.has(name) || read(folder(name)))) {
				wanted.set(name, spec);
			}
		});
	});

	wanted.forEach((range, name) => {
		const pkg = read(folder(name));
		if (!pkg) {
			problems.push(`${name} is not installed. Run yarn install --check-files.`);
			return;
		}
		if (semver.validRange(range) && !fits(pkg.version, range)) {
			problems.push(
				`${name} ${pkg.version} is installed, but package.json wants ${range}. Run yarn install --check-files.`
			);
		}

		// A second copy inside the package is what it would use, not the one of straymap.
		const nested = folder(name, 'node_modules');
		const isNested = (other) => fs.existsSync(path.join(nested, other, 'package.json'));
		const candidates = [
			...(fs.existsSync(nested) ? fs.readdirSync(nested) : []),
			...(fs.existsSync(path.join(nested, '@jhotadhari'))
				? fs.readdirSync(path.join(nested, '@jhotadhari')).map((n) => `@jhotadhari/${n}`)
				: []),
		];
		candidates
			.filter((other) => OWN.test(other) && isNested(other))
			.forEach((other) => {
				problems.push(
					`${name} has its own copy of ${other} (${read(path.join(nested, other)).version}) in ${name}/node_modules. ` +
						`Change the versions in package.json so that one copy is enough, and run yarn install.`
				);
			});

		Object.entries(pkg.peerDependencies ?? {})
			.filter(([peer]) => OWN.test(peer))
			.forEach(([peer, peerRange]) => {
				const needs = `${name} ${pkg.version} needs ${peer} ${peerRange}`;
				// As Node finds it from the folder of the package.
				const found = read(path.join(nested, peer)) ?? read(folder(peer));
				if (!found) {
					if (!pkg.peerDependenciesMeta?.[peer]?.optional) {
						problems.push(
							`${needs}, which is not installed. Add it to package.json and run yarn install.`
						);
					}
				} else if (!fits(found.version, peerRange)) {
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
