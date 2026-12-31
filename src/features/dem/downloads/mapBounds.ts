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

/** The areas of the maps. Files that can't be read are left out. */
export const getMapBounds = async (mapFiles: string[]): Promise<Bbox[]> => {
	const results = await Promise.allSettled(mapFiles.map((file) => getMapFileInfo!(file)));
	return results.flatMap((result) => (result.status === 'fulfilled' ? [result.value.bbox] : []));
};
