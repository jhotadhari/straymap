/**
 * Internal dependencies
 */
import type { OnlineAccessEntry } from '../onlineAccess/types';

const onlineAccess: OnlineAccessEntry[] = [
	{
		key: 'onlineRasterXYZ',
		purpose: 'baseMap.onlineAccess.rasterTiles.purpose',
		server: null,
		when: 'whileOn',
		sends: 'baseMap.onlineAccess.rasterTiles.sends',
	},
];

export default onlineAccess;
