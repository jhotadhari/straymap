/**
 * External dependencies
 */
import type { PayloadAction } from '@reduxjs/toolkit';
import { createSlice } from '@reduxjs/toolkit';

/**
 * Internal dependencies
 */
import { SliceSettingsBase } from '../../types';

export interface OnlineAccessSettings {
	/** Stops everything that would go online. */
	neverGoOnline: boolean;
}

export interface OnlineAccessState extends SliceSettingsBase, OnlineAccessSettings {}

export const initialSettings: OnlineAccessSettings = {
	neverGoOnline: false,
};

const initialState: OnlineAccessState = {
	initialized: false,
	...initialSettings,
};

export const onlineAccessSlice = createSlice({
	name: 'onlineAccess',
	initialState,
	reducers: {
		setInitialized: (state, action: PayloadAction<boolean>) => {
			state.initialized = action.payload;
		},
		setNeverGoOnline: (state, action: PayloadAction<boolean>) => {
			state.neverGoOnline = action.payload;
		},
	},
});

export const { setInitialized, setNeverGoOnline } = onlineAccessSlice.actions;

export default onlineAccessSlice.reducer;
