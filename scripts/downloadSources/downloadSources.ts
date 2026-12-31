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
import { THEMES } from '../../src/features/baseMap/downloads/themes';
import onlineAccess from '../../src/features/baseMap/onlineAccess';
import { getRedirectHosts } from '../../src/features/onlineAccess/utils';
import { parseFolders, parseTiles } from '../../src/features/dem/downloads/listing';

const root = path.resolve(__dirname, '../..');
const PAUSE_MS = 500;
/** The elevation server doesn't want to be read by crawlers: go slowly. */
const DEM_PAUSE_MS = 1500;
const DEM_SERVER =
	'https://ftp-stud.hs-esslingen.de/pub/Mirrors/download.mapsforge.org/maps/dem/dem3/';

const request = async (url: string, method: 'GET' | 'HEAD', pause = PAUSE_MS) => {
	await new Promise((resolve) => setTimeout(resolve, pause));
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

/** The themes with a fixed file: there, the size is right, and every host is declared. */
const checkThemes = async () => {
	for (const { name, file } of THEMES) {
		if (!('url' in file)) {
			continue;
		}
		const response = await request(file.url, 'HEAD');
		if (Number(response.headers.get('content-length')) !== file.size) {
			throw new Error(`Size of ${name} differs: ${file.url}`);
		}
		const host = new URL(response.url).host;
		if (
			host !== new URL(file.url).host &&
			!getRedirectHosts(file.url, onlineAccess).includes(host)
		) {
			throw new Error(`${name} is passed on to the undeclared host ${host}`);
		}
		console.log(`${name}: ok`);
	}
};

/**
 * The sizes of all elevation tiles. They never change, so this is only needed
 * once. One tile per folder is checked.
 */
const readDemTiles = async () => {
	const get = async (url: string) => (await request(url, 'GET', DEM_PAUSE_MS)).text();
	const folders = parseFolders(await get(DEM_SERVER));
	const tiles: Record<string, string> = {};
	for (const folder of folders) {
		const found = parseTiles(await get(`${DEM_SERVER}${folder}/`));
		if (found.length) {
			await request(`${DEM_SERVER}${folder}/${found[0]!.tile}.hgt.zip`, 'HEAD', DEM_PAUSE_MS);
			// Longitude and size, to keep the list small.
			tiles[folder] = found.map(({ tile, kib }) => `${tile.slice(3)}:${kib}`).join(',');
		}
		console.log(`${folder}: ${found.length}`);
	}
	return tiles;
};

const write = (file: string, data: unknown) =>
	fs.writeFileSync(path.join(root, file), JSON.stringify(data, null, '\t') + '\n');

/** `yarn downloadSources` reads the maps, `yarn downloadSources dem` the elevation tiles. */
export const downloadSources = async (which: string = 'maps') => {
	if (which === 'dem') {
		write('src/features/dem/downloads/sources.json', {
			server: DEM_SERVER,
			tiles: await readDemTiles(),
		});
		return;
	}
	await checkThemes();
	write('src/features/baseMap/downloads/sources.json', {
		server: SERVER,
		folders: await readOamFolders(),
	});
};
