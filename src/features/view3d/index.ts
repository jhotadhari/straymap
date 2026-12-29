/**
 * Internal dependencies
 */
import { selectInitialized } from './selectors';
import { initializeFromStorage } from './connectStorage';
import de from './assets/i18n/de.json';
import en from './assets/i18n/en.json';
import es from './assets/i18n/es.json';
import pt from './assets/i18n/pt.json';
import View3dController from './mapComponents/View3dController';
import NorthButton from './mapCornerComponents/NorthButton';
import View3dButton from './mapCornerComponents/View3dButton';
import SettingsView3d from './uiItems/SettingsView3d';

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
			key: 'view3d',
			label: 'view3d.title',
			icon: 'video-3d',
			Component: SettingsView3d,
		},
	],
	settingsPages: [
		{
			key: 'view3d',
			uiItemKey: 'view3d',
			priority: 2200,
		},
	],
	mapComponents: [
		{
			key: 'view3dController',
			Component: View3dController,
			priority: 100,
		},
	],
	// Above the button with the map credits
	mapCornerComponents: [
		{
			key: 'north',
			Component: NorthButton,
			priority: 80,
		},
		{
			key: 'view3d',
			Component: View3dButton,
			priority: 90,
		},
	],
};
