/**
 * External dependencies
 */
import { isAnyOf } from '@reduxjs/toolkit';
import { AppState } from 'react-native';
import DefaultPreference from 'react-native-default-preference';
import { get, isEqual, set } from 'lodash-es';

/**
 * Internal dependencies
 */
import {
	initialSettings,
	PROJECTIONS,
	setHeightMultiplier,
	setInitialized,
	setIsRotationEnabled,
	setIsTerrainEnabled,
	setIsTiltEnabled,
	setProjection,
	suspend,
	View3dSettings,
	View3dState,
} from './slice';
import { startAppListening } from '../../store/listenerMiddleware';
import { selectInitialized, selectIsGlobeShown, selectIsTerrainShown } from './selectors';
import { AppStore } from '../../store/store';
import { logError } from '../../lib/utils';

const settingsKey = 'view3dSettings';

/**
 * Set while the app starts with terrain or globe, and removed when that went
 * well. If it is still there at the next start, the app didn't survive, and
 * starts without them.
 */
const startingKey = 'view3dStarting';

/** The map was drawn for this long: the start went well. */
export const START_OK_MS = 10000;

export const confirmStart = () =>
	DefaultPreference.clear(startingKey).catch((err) => logError('view3d/connectStorage', err));

const guardStart = async (store: AppStore) => {
	const isStartFailed = (await DefaultPreference.get(startingKey)) === 'true';
	if (isStartFailed) {
		store.dispatch(suspend());
		await DefaultPreference.clear(startingKey);
		return;
	}
	const state = store.getState();
	if (selectIsTerrainShown(state) || selectIsGlobeShown(state)) {
		// Has to be on disk before the map is created.
		await DefaultPreference.set(startingKey, 'true');
		// Left before the start was over: Android may end the app now, which is
		// no failure.
		AppState.addEventListener('change', (appState) => {
			if (appState === 'background') {
				confirmStart();
			}
		});
	}
};

const restoreSettings = async (store: AppStore) => {
	const settingsStr = await DefaultPreference.get(settingsKey);
	if (!settingsStr) {
		return;
	}
	const settings = JSON.parse(settingsStr) as Partial<View3dSettings>;
	if (settings.projection && PROJECTIONS.includes(settings.projection)) {
		store.dispatch(setProjection(settings.projection));
	}
	if (typeof settings.isTiltEnabled === 'boolean') {
		store.dispatch(setIsTiltEnabled(settings.isTiltEnabled));
	}
	if (typeof settings.isRotationEnabled === 'boolean') {
		store.dispatch(setIsRotationEnabled(settings.isRotationEnabled));
	}
	if (typeof settings.isTerrainEnabled === 'boolean') {
		store.dispatch(setIsTerrainEnabled(settings.isTerrainEnabled));
	}
	if (typeof settings.heightMultiplier === 'number') {
		store.dispatch(setHeightMultiplier(settings.heightMultiplier));
	}
};

export const initializeFromStorage = async (store: AppStore): Promise<boolean> => {
	if (selectInitialized(store.getState())) {
		return true;
	}
	// One after the other: also when the settings can't be read, the start is
	// guarded, as terrain and globe are on by default.
	for (const step of [restoreSettings, guardStart]) {
		try {
			await step(store);
		} catch (err) {
			logError('view3d/connectStorage', err);
		}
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
		setProjection,
		setIsTiltEnabled,
		setIsRotationEnabled,
		setIsTerrainEnabled,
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
