/**
 * The shared part of the downloads: queue, storage, progress and the page
 * "Downloads". The features that offer files have their own lists of sources.
 */

/**
 * Internal dependencies
 */
import { initializeFromStorage } from './connectStorage';
import { selectInitialized } from './selectors';
import de from './assets/i18n/de.json';
import en from './assets/i18n/en.json';
import es from './assets/i18n/es.json';
import pt from './assets/i18n/pt.json';
import Downloads from './uiItems/Downloads';

export default {
	selectInitialized,
	initializeFromStorage,
	translation: {
		de,
		en,
		es,
		pt,
	},
	uiItems: [
		{
			key: 'downloads',
			label: 'downloads.title',
			icon: 'download',
			Component: Downloads,
		},
	],
};
