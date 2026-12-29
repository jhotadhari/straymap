/**
 * External dependencies
 */
import type { PayloadAction } from '@reduxjs/toolkit';
import { createSlice } from '@reduxjs/toolkit';

/**
 * Internal dependencies
 */
import { SliceSettingsBase } from '../../types';

export interface View3dSettings {
	/** Experimental setting: shows the 3D button. */
	isEnabled: boolean;
	/** 3D mode is on. Restored at the next start only with {@link restoreOnStart}. */
	isActive: boolean;
	/** The map can't be turned while it is seen from above. */
	northUpFromAbove: boolean;
	restoreOnStart: boolean;
	globe: boolean;
	/** Only for the look: 1 is true to scale. */
	heightMultiplier: number;
}

export interface View3dState extends SliceSettingsBase, View3dSettings {
	/**
	 * Runtime only. Stays on a bit longer than {@link isActive}, until the map
	 * is seen from above again.
	 */
	isTerrainShown: boolean;
}

export const HEIGHT_MULTIPLIER_MIN = 1;
export const HEIGHT_MULTIPLIER_MAX = 3;

export const isValidHeightMultiplier = (value: number) =>
	value >= HEIGHT_MULTIPLIER_MIN && value <= HEIGHT_MULTIPLIER_MAX;

export const initialSettings: View3dSettings = {
	isEnabled: false,
	isActive: false,
	northUpFromAbove: true,
	restoreOnStart: false,
	globe: true,
	heightMultiplier: 1,
};

const initialState: View3dState = {
	initialized: false,
	...initialSettings,
	isTerrainShown: false,
};

export const view3dSlice = createSlice({
	name: 'view3d',
	initialState,
	reducers: {
		setInitialized: (state, action: PayloadAction<boolean>) => {
			state.initialized = action.payload;
		},
		setIsEnabled: (state, action: PayloadAction<boolean>) => {
			state.isEnabled = action.payload;
			if (!action.payload) {
				state.isActive = false;
			}
		},
		setIsActive: (state, action: PayloadAction<boolean>) => {
			state.isActive = action.payload && state.isEnabled;
			if (state.isActive) {
				state.isTerrainShown = true;
			}
		},
		hideTerrain: (state) => {
			if (!state.isActive) {
				state.isTerrainShown = false;
			}
		},
		setNorthUpFromAbove: (state, action: PayloadAction<boolean>) => {
			state.northUpFromAbove = action.payload;
		},
		setRestoreOnStart: (state, action: PayloadAction<boolean>) => {
			state.restoreOnStart = action.payload;
		},
		setGlobe: (state, action: PayloadAction<boolean>) => {
			state.globe = action.payload;
		},
		setHeightMultiplier: (state, action: PayloadAction<number>) => {
			if (isValidHeightMultiplier(action.payload)) {
				// Steps of 0.1
				state.heightMultiplier = Math.round(action.payload * 10) / 10;
			}
		},
	},
});

export const {
	setInitialized,
	setIsEnabled,
	setIsActive,
	hideTerrain,
	setNorthUpFromAbove,
	setRestoreOnStart,
	setGlobe,
	setHeightMultiplier,
} = view3dSlice.actions;

export default view3dSlice.reducer;
