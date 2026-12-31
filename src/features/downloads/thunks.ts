/**
 * Connects the queue with the store and the native code.
 */

/**
 * External dependencies
 */
import type { Dispatch } from '@reduxjs/toolkit';

/**
 * Internal dependencies
 */
import type { AppThunk, RootState } from '../../store/store';
import NativeDownloadModule from '../../specs/NativeDownloadModule';
import {
	registerBackgroundTask,
	unregisterBackgroundTask,
	updateBackgroundTask,
} from '../../lib/backgroundTask';
import i18n from '../../assets/i18n/i18n';
import ensureNotificationPermission from '../../lib/notificationPermission';
import { logError } from '../../lib/utils';
import { setDirInfoCache } from '../dirs/slice';
import { selectNeverGoOnline } from '../onlineAccess/selectors';
import { getRedirectHosts } from '../onlineAccess/utils';
import { featureRegistry } from '../FeatureRegistry';
import { createRunner } from './runner';
import { selectItems } from './selectors';
import { enqueue, finishItem, interruptItems, removeItems, updateItem } from './slice';
import type { DownloadJob } from './types';

let runner: ReturnType<typeof createRunner> | undefined;

// Only plain actions are dispatched.
const getRunner = (dispatch: Dispatch, getState: () => RootState) =>
	(runner ??= createRunner({
		native: NativeDownloadModule,
		getItems: () => selectItems(getState()),
		isBlocked: () => selectNeverGoOnline(getState()),
		getRedirectHosts: (url) => getRedirectHosts(url, featureRegistry.getOnlineAccess()),
		update: (changes) => dispatch(updateItem(changes)),
		remove: (ids) => dispatch(removeItems(ids)),
		interruptItems: (ids, error) => dispatch(interruptItems({ ids, error })),
		finish: (record) => {
			dispatch(finishItem(record));
			// The file lists have to read the folders again. For elevation
			// files once, when all tiles are there.
			if (record.job.category !== 'dem') {
				dispatch(setDirInfoCache({}));
			}
		},
		startTask: async () => {
			const taskId = await registerBackgroundTask(i18n.t('downloads.title'), 100);
			return {
				taskId,
				setTitle: (title) => updateBackgroundTask(taskId, 0, title),
				end: () => unregisterBackgroundTask(taskId),
			};
		},
		onError: (err) => logError('downloads', err),
	}));

/** Puts downloads into the queue. Does nothing while the app may not go online. */
export const startDownloads =
	(jobs: DownloadJob[], volume: string): AppThunk =>
	(dispatch, getState) => {
		if (selectNeverGoOnline(getState())) {
			return;
		}
		dispatch(enqueue(jobs.map((job) => ({ job, volume }))));
		ensureNotificationPermission()
			.then(() => getRunner(dispatch, getState).run())
			.catch((err) => logError('downloads', err));
	};

export const cancelDownloads =
	(ids: string[]): AppThunk =>
	(dispatch, getState) => {
		getRunner(dispatch, getState)
			.cancel(ids)
			.catch((err) => logError('downloads', err));
	};

export const interruptDownloads = (): AppThunk => (dispatch, getState) =>
	getRunner(dispatch, getState).interrupt();
