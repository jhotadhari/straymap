/**
 * The folder for elevation files. A folder that the user chose is never
 * changed.
 */

/**
 * Internal dependencies
 */
import { resolveVolume } from '../../downloads/storage';

export interface DemTarget {
	/** Storage that the files go to. Undefined until the user chose one. */
	volume?: string;
	/** Where tiles can be there already: the folder that will be used. */
	dirs: `/${string}`[];
	/** The chosen folder can't be written to, the files go elsewhere. */
	isChosenUnusable: boolean;
}

export const getDemTarget = (
	volumes: string[],
	hgtDirPath?: string,
	chosenVolume?: string
): DemTarget => {
	const fromPath = hgtDirPath?.startsWith('/')
		? /^(.+)\/dem\/?$/.exec(hgtDirPath)?.[1]
		: undefined;
	const volume = fromPath ?? resolveVolume(volumes, chosenVolume);
	return {
		volume,
		dirs: volume ? [`${volume}/dem` as `/${string}`] : [],
		isChosenUnusable: !!hgtDirPath && !fromPath,
	};
};
