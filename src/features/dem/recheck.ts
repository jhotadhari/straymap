/**
 * A file that is in the folder when a download starts is never replaced: the
 * folder is read again then.
 */

/**
 * Internal dependencies
 */
import type { DownloadJob } from '../downloads/types';
import { getPresentTiles } from './downloads/tiles';
import { listTileFiles } from './tileFiles';

/** The tile jobs that are still missing on the storage, and those that are there. */
export const recheckTiles = async (jobs: DownloadJob[], volume: string) => {
	const files = await listTileFiles([`${volume}/dem`]);
	const tiles = getPresentTiles(files.map(({ name }) => name));
	// The title of a tile job is the name of its tile.
	return {
		missing: jobs.filter(({ title }) => !tiles.has(title)),
		present: jobs.filter(({ title }) => tiles.has(title)),
	};
};
