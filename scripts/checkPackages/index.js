#!/usr/bin/env node
/**
 * Stops a release when a package comes from a local folder, or when own packages
 * are not installed as package.json says or don't fit together. Yarn 1 only warns
 * about the latter.
 */
const { findPackageProblems } = require('./check');

const problems = findPackageProblems();
if (problems.length) {
	console.error(problems.join('\n'));
	process.exitCode = 1;
} else {
	console.log('OK: the packages can be released.');
}
