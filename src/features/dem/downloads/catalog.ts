/**
 * Internal dependencies
 */
import type { DownloadJob } from '../../downloads/types';
import { parseTileList } from './tiles';
import sources from './sources.json';

let sizes: Map<string, number> | undefined;

/** The tiles of the server with their download size in bytes. */
export const getTileSizes = () => (sizes ??= parseTileList(sources.tiles));

/** The date of the files on the server; they don't change. */
const DATE = '2016-02-13T00:00';

export const getTileJob = ({ tile, size }: { tile: string; size: number }): DownloadJob => ({
	id: `dem3/${tile}`,
	title: tile,
	url: `${sources.server}${tile.slice(0, 3)}/${tile}.hgt.zip`,
	kind: 'zip',
	folder: 'dem',
	date: DATE,
	size,
	category: 'dem',
});
