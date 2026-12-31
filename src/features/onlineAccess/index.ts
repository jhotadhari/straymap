/**
 * Internal dependencies
 */
import { initializeFromStorage } from './connectStorage';
import { selectInitialized } from './selectors';
import de from './assets/i18n/de.json';
import en from './assets/i18n/en.json';
import es from './assets/i18n/es.json';
import pt from './assets/i18n/pt.json';
import OnlineAccess from './uiItems/OnlineAccess';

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
			key: 'onlineAccess',
			label: 'onlineAccess.title',
			icon: 'web',
			Component: OnlineAccess,
		},
	],
	settingsPages: [
		{
			key: 'onlineAccess',
			uiItemKey: 'onlineAccess',
			priority: 2500,
		},
	],
};
