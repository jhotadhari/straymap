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
	initialSettings,
	setGlobe,
	setHeightMultiplier,
	setInitialized,
	setIsActive,
	setIsEnabled,
	setNorthUpFromAbove,
	setRestoreOnStart,
	View3dSettings,
	View3dState,
} from './slice';
import { startAppListening } from '../../store/listenerMiddleware';
import { selectInitialized } from './selectors';
import { AppStore } from '../../store/store';
import { logError } from '../../lib/utils';

const settingsKey = 'view3dSettings';

/**
 * Set while the app starts in 3D and removed when that went well. If it is
 * still there at the next start, the app didn't survive, and starts in 2D.
 */
const startingKey = 'view3dStarting';

/** The map was drawn in 3D for this long: the start went well. */
export const START_OK_MS = 10000;

const restoreActive = async (store: AppStore) => {
	const isStartFailed = (await DefaultPreference.get(startingKey)) === 'true';
	if (isStartFailed) {
		await DefaultPreference.clear(startingKey);
		return;
	}
	// Has to be on disk before the map is created.
	await DefaultPreference.set(startingKey, 'true');
	store.dispatch(setIsActive(true));
};

export const confirmStart = () =>
	DefaultPreference.clear(startingKey).catch((err) => logError('view3d/connectStorage', err));

export const initializeFromStorage = async (store: AppStore): Promise<boolean> => {
	if (selectInitialized(store.getState())) {
		return true;
	}
	try {
		const settingsStr = await DefaultPreference.get(settingsKey);
		if (settingsStr) {
			const settings = JSON.parse(settingsStr) as Partial<View3dSettings>;
			if (typeof settings.northUpFromAbove === 'boolean') {
				store.dispatch(setNorthUpFromAbove(settings.northUpFromAbove));
			}
			if (typeof settings.restoreOnStart === 'boolean') {
				store.dispatch(setRestoreOnStart(settings.restoreOnStart));
			}
			if (typeof settings.globe === 'boolean') {
				store.dispatch(setGlobe(settings.globe));
			}
			if (typeof settings.heightMultiplier === 'number') {
				store.dispatch(setHeightMultiplier(settings.heightMultiplier));
			}
			if (typeof settings.isEnabled === 'boolean') {
				store.dispatch(setIsEnabled(settings.isEnabled));
			}
			if (settings.isEnabled && settings.restoreOnStart && settings.isActive) {
				await restoreActive(store);
			}
		}
	} catch (err) {
		logError('view3d/connectStorage', err);
	}
	store.dispatch(setInitialized(true));
	return true;
};

export const saveToStorage = (state: View3dState) => {
	if (!state.initialized) {
		return;
	}
	const settingsToSave: Partial<View3dSettings> = {};
	Object.keys(initialSettings).forEach((key) => {
		const valueToSave = get(state, key);
		if (!isEqual(valueToSave, get(initialSettings, key))) {
			set(settingsToSave, key, valueToSave);
		}
	});
	return DefaultPreference.set(settingsKey, JSON.stringify(settingsToSave));
};

startAppListening({
	matcher: isAnyOf(
		setIsEnabled,
		setIsActive,
		setNorthUpFromAbove,
		setRestoreOnStart,
		setGlobe,
		setHeightMultiplier
	),
	effect: async (_action, listenerApi) => {
		try {
			await saveToStorage(listenerApi.getState().view3d);
		} catch (err) {
			logError('view3d/saveToStorage', err);
		}
	},
});
