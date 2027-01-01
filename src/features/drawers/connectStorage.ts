/**
 * External dependencies
 */
import { isAnyOf } from '@reduxjs/toolkit';
import DefaultPreference from 'react-native-default-preference';
import { get, isEqual, set } from 'lodash-es';

/**
 * Internal dependencies
 */
import {
	DrawersSettings,
	DrawersState,
	initialSettings,
	setInitialized,
	setItemKeys,
	setSelectedKey,
	setSortable,
	moveItemKey,
	toggleItemKeySide,
} from './slice';
import { startAppListening } from '../../store/listenerMiddleware';
import { selectInitialized } from './selectors';
import { AppStore } from '../../store/store';
import { logError } from '../../lib/utils';
import { featureRegistry } from '../FeatureRegistry';

const settingsKey = 'drawersSettings';

/**
 * Removes item keys that no longer match a registered drawer panel.
 * Protects against keys persisted by older app versions (e.g. `searchPlace`,
 * `brouter`, `position`, `waypoints`) after the routing panels were merged.
 */
export const filterObsoleteDrawerKeys = (itemKeys: string[]): string[] => {
	const validKeys = Object.keys(featureRegistry.getDrawerPanels());
	return itemKeys.filter((key) => validKeys.includes(key));
};

/** Older app versions saved the selected panels as `activeKeyLeft`/`activeKeyRight`. */
type SavedDrawersSettings = Partial<DrawersState> & {
	activeKeyLeft?: string;
	activeKeyRight?: string;
};

/**
 * The saved selected panel of each side, also from settings of older versions.
 */
export const getSavedSelectedKeys = (
	settings: SavedDrawersSettings
): Pick<DrawersSettings, 'selectedKeyLeft' | 'selectedKeyRight'> => ({
	selectedKeyLeft: settings.selectedKeyLeft ?? settings.activeKeyLeft,
	selectedKeyRight: settings.selectedKeyRight ?? settings.activeKeyRight,
});

/**
 * Loads settings from defaultPreferences and dispatches them to the store.
 */
export const initializeFromStorage = (store: AppStore) => {
	if (selectInitialized(store.getState())) {
		return;
	}
	DefaultPreference.get(settingsKey)
		.then((newSettingsStr) => {
			if (newSettingsStr) {
				const newSettings = JSON.parse(newSettingsStr) as SavedDrawersSettings;
				if (newSettings?.itemKeysLeft) {
					store.dispatch(
						setItemKeys({
							side: 'left',
							itemKeys: filterObsoleteDrawerKeys(newSettings.itemKeysLeft),
						})
					);
				}
				if (newSettings?.itemKeysRight) {
					store.dispatch(
						setItemKeys({
							side: 'right',
							itemKeys: filterObsoleteDrawerKeys(newSettings.itemKeysRight),
						})
					);
				}
				if (newSettings?.itemKeysAvailable) {
					store.dispatch(
						setItemKeys({
							side: 'available',
							itemKeys: filterObsoleteDrawerKeys(newSettings.itemKeysAvailable),
						})
					);
				}
				const { selectedKeyLeft, selectedKeyRight } = getSavedSelectedKeys(
					newSettings ?? {}
				);
				if (selectedKeyLeft) {
					store.dispatch(
						setSelectedKey({
							side: 'left',
							selectedKey: selectedKeyLeft,
						})
					);
				}
				if (selectedKeyRight) {
					store.dispatch(
						setSelectedKey({
							side: 'right',
							selectedKey: selectedKeyRight,
						})
					);
				}
				if (undefined !== newSettings?.sortable) {
					store.dispatch(setSortable(newSettings.sortable));
				}
			}
		})
		.catch((err) => logError('drawers/connectStorage', err))
		.finally(() => {
			// Always complete init — a failed storage read or corrupt
			// JSON must degrade to defaults, not hang app startup.
			store.dispatch(setInitialized(true));
		});
};

/**
 * Compares settings in this store slice with initialSettings,
 * and saves anything that differs to initialSettings to defaultPreferences.
 */
export const saveToStorage = (drawersState: DrawersState, actionType: string) => {
	if (!drawersState.initialized) {
		return;
	}
	const settingsToSave: Partial<DrawersSettings> = {};
	Object.keys(initialSettings).forEach((key) => {
		let shouldSave = false;
		let valueToSave;
		switch (key) {
			default:
				valueToSave = get(drawersState, key);
				shouldSave = !isEqual(valueToSave, get(initialSettings, key));
		}
		if (shouldSave) {
			set(settingsToSave, key, valueToSave);
		}
	});
	if (__DEV__ && globalThis.shouldLog.saveToStorage) {
		console.log('DEBUG saveToStorage', settingsKey, actionType, settingsToSave);
	}
	return DefaultPreference.set(settingsKey, JSON.stringify(settingsToSave));
};

/**
 * Listens to action that change settings in this store slice,
 * and calls the function to save them to defaultPreferences.
 */
startAppListening({
	matcher: isAnyOf(setItemKeys, setSelectedKey, setSortable, moveItemKey, toggleItemKeySide),
	effect: async (action, listenerApi) => {
		try {
			await saveToStorage(listenerApi.getState().drawers, action.type);
		} catch (err) {
			logError('saveToStorage', err);
		}
	},
});
