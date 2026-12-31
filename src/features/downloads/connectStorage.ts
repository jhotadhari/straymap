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

let write: (() => Promise<unknown>) | undefined;
let isWriting = false;

/**
 * One write at a time, always of the latest state: a long queue changes often.
 * No timers, they don't run while the app is in the background.
 */
const save = async (next: () => Promise<unknown>) => {
	write = next;
	if (isWriting) {
		return;
	}
	isWriting = true;
	try {
		while (write) {
			const current = write;
			write = undefined;
			await current();
		}
	} catch (err) {
		logError('downloads/connectStorage', err);
	} finally {
		isWriting = false;
	}
};

startAppListening({
	matcher: isAnyOf(
		enqueue,
		updateItem,
		removeItems,
		interruptItems,
		finishItem,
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
		);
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
