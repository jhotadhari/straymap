#!/usr/bin/env node

const path = require('path');
const tsx = require('tsx/cjs/api');

const { onlineAccessTable } = tsx.require(
	path.resolve(__dirname, './onlineAccessTable.ts'),
	__filename
);

try {
	onlineAccessTable();
} catch (err) {
	console.error(err?.message ?? err);
	process.exit(1);
}
