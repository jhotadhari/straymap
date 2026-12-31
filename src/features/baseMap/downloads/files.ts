/**
 * Which files of the OpenAndroMaps server are offered. Also used by
 * `yarn downloadSources`, so only type imports.
 */

/**
 * Internal dependencies
 */
import type { ListingFile } from '../../downloads/listing';

export const SERVER = 'https://ftp.gwdg.de/pub/misc/openstreetmap/openandromaps/';

export type ListKey = 'maps' | 'world' | 'theme';

/** The groups as on the website, with their folders on the server. */
export const FOLDERS: readonly { key: string; list: ListKey; path: string }[] = [
	...[
		'europe',
		'germany',
		'asia',
		'china',
		'russia',
		'africa',
		'usa',
		'canada',
		'southamerica',
		'oceania',
	].map((key) => ({ key, list: 'maps' as const, path: `mapsV5/${key}/` })),
	{ key: 'world', list: 'world', path: 'world/' },
	{ key: 'theme', list: 'theme', path: 'themes/elevate/' },
];

const stem = (name: string) => name.replace(/\.[^.]*$/, '');

/** The files of a listing that the app offers. */
export const selectFiles = (list: ListKey, files: readonly ListingFile[]): ListingFile[] => {
	switch (list) {
		case 'maps':
			return files.filter(({ name }) => name.endsWith('.zip'));
		case 'theme':
			return files.filter(({ name }) => name === 'Elevate.zip');
		case 'world': {
			// Only the maps of the whole world, not the regional ones. The zip
			// where there is one, it is the smaller download.
			const world = files.filter(({ name }) => name.startsWith('OAM-World-'));
			const zipped = new Set(
				world.filter(({ name }) => name.endsWith('.zip')).map(({ name }) => stem(name))
			);
			return world.filter(
				({ name }) =>
					name.endsWith('.zip') || (name.endsWith('.mbtiles') && !zipped.has(stem(name)))
			);
		}
	}
};
