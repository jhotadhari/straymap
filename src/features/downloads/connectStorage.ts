/**
 * External dependencies
 */
import { isAnyOf } from '@reduxjs/toolkit';
import DefaultPreference from 'react-native-default-preference';
import { pick } from 'lodash-es';

/**
 * Internal dependencies
 */
import {
	dismissCompleted,
	enqueue,
	finishItem,
	forgetInstalled,
	initialSettings,
	removeItem,
	restore,
	setInitialized,
	setVolume,
	updateItem,
} from './slice';
import { startAppListening } from '../../store/listenerMiddleware';
import { selectInitialized } from './selectors';
import { interruptDownloads } from './thunks';
import { setNeverGoOnline } from '../onlineAccess/slice';
import { AppStore } from '../../store/store';
import { logError } from '../../lib/utils';

const settingsKey = 'downloadsSettings';

export const initializeFromStorage = (store: AppStore) => {
	if (selectInitialized(store.getState())) {
		return;
	}
	DefaultPreference.get(settingsKey)
		.then((settings) => {
			if (settings) {
				store.dispatch(restore(JSON.parse(settings)));
			}
		})
		.catch((err) => logError('downloads/connectStorage', err))
		.finally(() => store.dispatch(setInitialized(true)));
};

startAppListening({
	matcher: isAnyOf(
		enqueue,
		updateItem,
		removeItem,
		finishItem,
		dismissCompleted,
		forgetInstalled,
		setVolume
	),
	effect: async (_action, listenerApi) => {
		// A long queue changes often: write once when it calms down.
		listenerApi.cancelActiveListeners();
		await listenerApi.delay(300);
		const state = listenerApi.getState();
		if (!selectInitialized(state)) {
			return;
		}
		try {
			await DefaultPreference.set(
				settingsKey,
				JSON.stringify(pick(state.downloads, Object.keys(initialSettings)))
			);
		} catch (err) {
			logError('downloads/connectStorage', err);
		}
	},
});

// "Never go online" also stops what is running.
startAppListening({
	actionCreator: setNeverGoOnline,
	effect: (action, listenerApi) => {
		if (action.payload) {
			listenerApi.dispatch(interruptDownloads());
		}
	},
});
