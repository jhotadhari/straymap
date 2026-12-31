/**
 * External dependencies
 */
import DefaultPreference from 'react-native-default-preference';

/**
 * Internal dependencies
 */
import { setInitialized, setNeverGoOnline } from './slice';
import { startAppListening } from '../../store/listenerMiddleware';
import { selectInitialized, selectNeverGoOnline } from './selectors';
import { AppStore } from '../../store/store';
import { logError } from '../../lib/utils';

const settingsKey = 'onlineAccessSettings';

export const initializeFromStorage = (store: AppStore) => {
	if (selectInitialized(store.getState())) {
		return;
	}
	DefaultPreference.get(settingsKey)
		.then((settings) => {
			if (settings) {
				store.dispatch(setNeverGoOnline(!!JSON.parse(settings).neverGoOnline));
			}
			store.dispatch(setInitialized(true));
		})
		.catch((err) => {
			logError('onlineAccess/connectStorage', err);
			// The setting is unknown: better not go online.
			store.dispatch(setNeverGoOnline(true));
			store.dispatch(setInitialized(true));
		});
};

startAppListening({
	actionCreator: setNeverGoOnline,
	effect: async (_action, listenerApi) => {
		const state = listenerApi.getState();
		if (!selectInitialized(state)) {
			return;
		}
		try {
			await DefaultPreference.set(
				settingsKey,
				JSON.stringify({ neverGoOnline: selectNeverGoOnline(state) })
			);
		} catch (err) {
			logError('onlineAccess/connectStorage', err);
		}
	},
});
