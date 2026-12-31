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
	interruptItems,
	removeItems,
	removeLeftover,
	restore,
	setInitialized,
	setVolume,
	updateItem,
} from './slice';
import { startAppListening } from '../../store/listenerMiddleware';
import { selectInitialized } from './selectors';
import { save } from './persist';
import { getStaleZips } from './storage';
import NativeDownloadModule from '../../specs/NativeDownloadModule';
import { interruptDownloads } from './thunks';
import { setNeverGoOnline } from '../onlineAccess/slice';
import { AppStore } from '../../store/store';
import { logError } from '../../lib/utils';

const settingsKey = 'downloadsSettings';

/** Zips of finished downloads that the app was ended before it could delete. */
const deleteStaleZips = (store: AppStore) => {
	const { leftovers, items } = store.getState().downloads;
	for (const zip of getStaleZips(leftovers, items)) {
		NativeDownloadModule.deleteDownload(zip, true)
			.then(() => store.dispatch(removeLeftover(zip)))
			.catch((err) => logError('downloads/connectStorage', err));
	}
};

export const initializeFromStorage = (store: AppStore) => {
	if (selectInitialized(store.getState())) {
		return;
	}
	DefaultPreference.get(settingsKey)
		.then((settings) => {
			if (settings) {
				store.dispatch(restore(JSON.parse(settings)));
				deleteStaleZips(store);
			}
		})
		.catch((err) => logError('downloads/connectStorage', err))
		.finally(() => store.dispatch(setInitialized(true)));
};

startAppListening({
	matcher: isAnyOf(
		enqueue,
		updateItem,
		removeItems,
		interruptItems,
		finishItem,
		removeLeftover,
		dismissCompleted,
		forgetInstalled,
		setVolume
	),
	effect: async (_action, listenerApi) => {
		if (!selectInitialized(listenerApi.getState())) {
			return;
		}
		await save(() =>
			DefaultPreference.set(
				settingsKey,
				JSON.stringify(pick(listenerApi.getState().downloads, Object.keys(initialSettings)))
			)
		).catch((err) => logError('downloads/connectStorage', err));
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
