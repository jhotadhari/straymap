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

/**
 * The tile jobs that are still missing on the storage, and those that are there.
 * `activeIds` are queued or running when this is called: they are not missing,
 * one of them can finish while the folder is read.
 */
export const recheckTiles = async (
	jobs: DownloadJob[],
	volume: string,
	activeIds: ReadonlySet<string> = new Set()
) => {
	const files = await listTileFiles([`${volume}/dem`]);
	const tiles = getPresentTiles(files.map(({ name }) => name));
	// The title of a tile job is the name of its tile.
	return {
		missing: jobs.filter(({ id, title }) => !tiles.has(title) && !activeIds.has(id)),
		present: jobs.filter(({ title }) => tiles.has(title)),
	};
};
