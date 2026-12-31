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
import { createRunner } from './runner';
import { selectItems } from './selectors';
import { enqueue, finishItem, removeItem, updateItem } from './slice';
import type { DownloadJob } from './types';

let runner: ReturnType<typeof createRunner> | undefined;

// Only plain actions are dispatched.
const getRunner = (dispatch: Dispatch, getState: () => RootState) =>
	(runner ??= createRunner({
		native: NativeDownloadModule,
		getItems: () => selectItems(getState()),
		isBlocked: () => selectNeverGoOnline(getState()),
		update: (changes) => dispatch(updateItem(changes)),
		remove: (id) => dispatch(removeItem(id)),
		finish: (record) => {
			dispatch(finishItem(record));
			// The file lists have to read the folders again.
			dispatch(setDirInfoCache({}));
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

export const cancelDownload =
	(id: string): AppThunk =>
	(dispatch, getState) => {
		getRunner(dispatch, getState)
			.cancel(id)
			.catch((err) => logError('downloads', err));
	};

export const interruptDownloads = (): AppThunk => (dispatch, getState) =>
	getRunner(dispatch, getState).interrupt();
