/**
 * The folder for elevation files. A folder that the user chose is never
 * changed.
 */

/**
 * Internal dependencies
 */
import type { AbsPathsMap } from '../../dirs/types';

export interface DemTarget {
	/** Set when the chosen folder says to which storage the files go. */
	volume?: string;
	/** Folders to look into for tiles that are there. */
	dirs: `/${string}`[];
	/** The chosen folder can't be written to, the files go elsewhere. */
	isChosenUnusable: boolean;
}

export const getDemTarget = (appDirs: AbsPathsMap, hgtDirPath?: string): DemTarget => {
	const volume = hgtDirPath?.startsWith('/') ? /^(.+)\/dem\/?$/.exec(hgtDirPath)?.[1] : undefined;
	return {
		volume,
		dirs: volume ? [`${volume}/dem` as `/${string}`] : (appDirs.dem ?? []),
		isChosenUnusable: !!hgtDirPath && !volume,
	};
};
