/**
 * The area of a `.map` file, from its header. Needs `getMapFileInfo` of
 * react-native-mapsforge-vtm; without it the choices for maps are not offered.
 */

/**
 * External dependencies
 */
import * as mapsforge from 'react-native-mapsforge-vtm';

/**
 * Internal dependencies
 */
import type { Bbox } from './tiles';

type GetMapFileInfo = (mapFile: string) => Promise<{ bbox: Bbox }>;

const getMapFileInfo = (mapsforge as { getMapFileInfo?: GetMapFileInfo }).getMapFileInfo;

export const canReadMapBounds = () => !!getMapFileInfo;

/** The areas of the maps, one after the other. Files that can't be read are left out. */
export const getMapBounds = async (
	mapFiles: string[],
	onProgress: (done: number, total: number) => void,
	isCurrent: () => boolean
): Promise<Bbox[]> => {
	const bboxes: Bbox[] = [];
	for (const [index, file] of mapFiles.entries()) {
		if (!isCurrent()) {
			break;
		}
		onProgress(index + 1, mapFiles.length);
		try {
			bboxes.push((await getMapFileInfo!(file)).bbox);
		} catch {
			// Not a readable map.
		}
	}
	return bboxes;
};
