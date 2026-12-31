/**
 * Internal dependencies
 */
import type { OnlineAccessEntry } from '../onlineAccess/types';

const onlineAccess: OnlineAccessEntry[] = [
	{
		key: 'demTiles',
		purpose: 'dem.onlineAccess.purpose',
		server: 'ftp-stud.hs-esslingen.de',
		when: 'tap',
		sends: 'dem.onlineAccess.sends',
	},
];

export default onlineAccess;
