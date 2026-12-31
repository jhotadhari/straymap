#!/usr/bin/env node

const path = require('path');
const tsx = require('tsx/cjs/api');

const { downloadSources } = tsx.require(
	path.resolve(__dirname, './downloadSources.ts'),
	__filename
);

downloadSources(process.argv[2]).catch((err) => {
	console.error(err?.message ?? err);
	process.exit(1);
});
