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
	{
		key: 'mapDownloads',
		purpose: 'baseMap.onlineAccess.mapDownloads.purpose',
		server: 'ftp.gwdg.de',
		when: 'tap',
		sends: 'baseMap.onlineAccess.mapDownloads.sends',
	},
];

export default onlineAccess;
