/**
 * External dependencies
 */
import { createSlice, PayloadAction } from '@reduxjs/toolkit';

/**
 * Internal dependencies
 */
import { SliceSettingsBase } from '../../types';
import type { DownloadItem, InstalledRecord } from './types';

export interface DownloadsSettings {
	/** Waiting, running and unfinished downloads, in the order of the queue. */
	items: DownloadItem[];
	installed: { [id: string]: InstalledRecord };
	/** Finished downloads that the user wasn't asked about yet. */
	completed: string[];
	/** The storage that the user chose. */
	volume?: string;
}

export interface DownloadsState extends SliceSettingsBase, DownloadsSettings {}

export const initialSettings: DownloadsSettings = {
	items: [],
	installed: {},
	completed: [],
	volume: undefined,
};

const initialState: DownloadsState = {
	initialized: false,
	...initialSettings,
};

export const downloadsSlice = createSlice({
	name: 'downloads',
	initialState,
	reducers: {
		setInitialized: (state, action: PayloadAction<boolean>) => {
			state.initialized = action.payload;
		},
		restore: (state, action: PayloadAction<Partial<DownloadsSettings>>) => {
			const { items = [], ...rest } = action.payload;
			Object.assign(state, rest);
			// Nothing runs after a start of the app; going on is up to the user.
			state.items = items.map((item) =>
				item.status === 'failed' ? item : { ...item, status: 'interrupted' }
			);
		},
		enqueue: (state, action: PayloadAction<Pick<DownloadItem, 'job' | 'volume'>>) => {
			const { id } = action.payload.job;
			const existing = state.items.find((item) => item.job.id === id);
			if (
				existing &&
				[
					'queued',
					'downloading',
					'unpacking',
				].includes(existing.status)
			) {
				return;
			}
			// The same file doesn't have to be downloaded again.
			const isDownloaded =
				existing?.job.date === action.payload.job.date &&
				existing?.volume === action.payload.volume &&
				existing.isDownloaded;
			state.items = state.items.filter((item) => item.job.id !== id);
			state.completed = state.completed.filter((other) => other !== id);
			state.items.push({
				...action.payload,
				status: 'queued',
				...(isDownloaded && { isDownloaded }),
			});
		},
		updateItem: (
			state,
			action: PayloadAction<{ id: string } & Partial<Omit<DownloadItem, 'job'>>>
		) => {
			const { id, ...changes } = action.payload;
			const item = state.items.find(({ job }) => job.id === id);
			if (item) {
				Object.assign(item, changes);
			}
		},
		removeItem: (state, action: PayloadAction<string>) => {
			state.items = state.items.filter(({ job }) => job.id !== action.payload);
		},
		finishItem: (state, action: PayloadAction<InstalledRecord>) => {
			const { id } = action.payload.job;
			state.items = state.items.filter(({ job }) => job.id !== id);
			state.installed[id] = action.payload;
			state.completed.push(id);
		},
		dismissCompleted: (state, action: PayloadAction<string>) => {
			state.completed = state.completed.filter((id) => id !== action.payload);
		},
		setVolume: (state, action: PayloadAction<string>) => {
			state.volume = action.payload;
		},
	},
});

export const {
	setInitialized,
	restore,
	enqueue,
	updateItem,
	removeItem,
	finishItem,
	dismissCompleted,
	setVolume,
} = downloadsSlice.actions;

export default downloadsSlice.reducer;
