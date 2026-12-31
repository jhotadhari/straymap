/**
 * Reads the listings of the download servers, checks every link, and writes
 * the lists that ship with the app. One request at a time, only listings and
 * headers.
 */

/**
 * External dependencies
 */
import fs from 'fs';
import path from 'path';

/**
 * Internal dependencies
 */
import { parseListing } from '../../src/features/downloads/listing';
import { FOLDERS, SERVER, selectFiles } from '../../src/features/baseMap/downloads/files';

const root = path.resolve(__dirname, '../..');
const PAUSE_MS = 500;

const request = async (url: string, method: 'GET' | 'HEAD') => {
	await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
	const response = await fetch(url, { method, headers: { 'User-Agent': 'Straymap' } });
	if (!response.ok) {
		throw new Error(`${response.status} ${url}`);
	}
	return response;
};

const readOamFolders = async () => {
	const folders: Record<string, unknown> = {};
	for (const { key, list, path: folder } of FOLDERS) {
		const listing = await (await request(SERVER + folder, 'GET')).text();
		const files = selectFiles(list, parseListing(listing));
		if (!files.length) {
			throw new Error(`No files in ${folder}`);
		}
		for (const file of files) {
			const url = SERVER + folder + encodeURIComponent(file.name);
			const size = Number((await request(url, 'HEAD')).headers.get('content-length'));
			if (size !== file.size) {
				throw new Error(`Size differs from the listing: ${url}`);
			}
		}
		console.log(`${folder}: ${files.length}`);
		folders[key] = files;
	}
	return folders;
};

const write = (file: string, data: unknown) =>
	fs.writeFileSync(path.join(root, file), JSON.stringify(data, null, '\t') + '\n');

export const downloadSources = async () => {
	write('src/features/baseMap/downloads/sources.json', {
		server: SERVER,
		folders: await readOamFolders(),
	});
};
