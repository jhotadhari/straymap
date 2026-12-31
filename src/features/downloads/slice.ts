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
	/** Zips of finished downloads that are not deleted yet. */
	leftovers: string[];
	/** The storage that the user chose. */
	volume?: string;
}

export interface DownloadsState extends SliceSettingsBase, DownloadsSettings {}

export const initialSettings: DownloadsSettings = {
	items: [],
	installed: {},
	completed: [],
	leftovers: [],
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
		enqueue: (state, action: PayloadAction<Pick<DownloadItem, 'job' | 'volume'>[]>) => {
			const byId = new Map(state.items.map((item) => [item.job.id, item]));
			const added = action.payload.filter(({ job }) => {
				const status = byId.get(job.id)?.status;
				return !status || status === 'interrupted' || status === 'failed';
			});
			const ids = new Set(added.map(({ job }) => job.id));
			state.items = state.items.filter(({ job }) => !ids.has(job.id));
			state.completed = state.completed.filter((id) => !ids.has(id));
			for (const { job, volume } of added) {
				const existing = byId.get(job.id);
				// The same file doesn't have to be downloaded again.
				const isDownloaded =
					existing?.job.date === job.date &&
					existing.volume === volume &&
					existing.isDownloaded;
				state.items.push({
					job,
					volume,
					status: 'queued',
					...(isDownloaded && { isDownloaded }),
				});
			}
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
		interruptItems: (
			state,
			action: PayloadAction<{ ids: string[]; error?: DownloadItem['error'] }>
		) => {
			const ids = new Set(action.payload.ids);
			for (const item of state.items) {
				if (ids.has(item.job.id)) {
					item.status = 'interrupted';
					item.error = action.payload.error;
				}
			}
		},
		removeItems: (state, action: PayloadAction<string[]>) => {
			const ids = new Set(action.payload);
			state.items = state.items.filter(({ job }) => !ids.has(job.id));
		},
		finishItem: {
			prepare: (record: InstalledRecord, leftover?: string) => ({
				payload: { record, leftover },
			}),
			reducer: (
				state,
				action: PayloadAction<{ record: InstalledRecord; leftover?: string }>
			) => {
				const { record, leftover } = action.payload;
				const { id } = record.job;
				state.items = state.items.filter(({ job }) => job.id !== id);
				state.installed[id] = record;
				state.completed.push(id);
				if (leftover && !state.leftovers.includes(leftover)) {
					state.leftovers.push(leftover);
				}
			},
		},
		removeLeftover: (state, action: PayloadAction<string>) => {
			state.leftovers = state.leftovers.filter((path) => path !== action.payload);
		},
		dismissCompleted: (state, action: PayloadAction<string>) => {
			state.completed = state.completed.filter((id) => id !== action.payload);
		},
		/** Drops finished downloads that don't have to be remembered. */
		forgetInstalled: (state, action: PayloadAction<string[]>) => {
			const ids = new Set(action.payload);
			state.completed = state.completed.filter((id) => !ids.has(id));
			for (const id of ids) {
				delete state.installed[id];
			}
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
	interruptItems,
	removeItems,
	finishItem,
	removeLeftover,
	dismissCompleted,
	forgetInstalled,
	setVolume,
} = downloadsSlice.actions;

export default downloadsSlice.reducer;
