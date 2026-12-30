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
	/** Experimental setting: the map is always in 3D mode. */
	isEnabled: boolean;
	/** The map can also be turned in 2D. In 3D it always can. */
	rotateIn2d: boolean;
	globe: boolean;
	/** Only for the look: 1 is true to scale. */
	heightMultiplier: number;
}

export interface View3dState extends SliceSettingsBase, View3dSettings {
	/**
	 * Runtime only. Off in spite of {@link isEnabled} when the last start failed
	 * or the memory ran low, until the next start.
	 */
	isActive: boolean;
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
	rotateIn2d: false,
	globe: true,
	heightMultiplier: 1,
};

const initialState: View3dState = {
	initialized: false,
	...initialSettings,
	isActive: false,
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
		setRotateIn2d: (state, action: PayloadAction<boolean>) => {
			state.rotateIn2d = action.payload;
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
	setRotateIn2d,
	setGlobe,
	setHeightMultiplier,
} = view3dSlice.actions;

export default view3dSlice.reducer;
