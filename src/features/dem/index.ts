/**
 * Elevation files (DEM): downloading them for an area.
 */

/**
 * Internal dependencies
 */
import de from './assets/i18n/de.json';
import en from './assets/i18n/en.json';
import es from './assets/i18n/es.json';
import pt from './assets/i18n/pt.json';
import DemDownloadsDone from './components/DemDownloadsDone';
import onlineAccess from './onlineAccess';

export default {
	selectInitialized: () => true,
	translation: {
		de,
		en,
		es,
		pt,
	},
	onlineAccess,
	appOverlays: [
		{
			key: 'demDownloadsDone',
			Component: DemDownloadsDone,
			priority: 500,
		},
	],
};
