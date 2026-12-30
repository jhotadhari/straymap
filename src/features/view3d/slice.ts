/**
 * External dependencies
 */
import type { PayloadAction } from '@reduxjs/toolkit';
import { createSlice } from '@reduxjs/toolkit';

/**
 * Internal dependencies
 */
import { SliceSettingsBase } from '../../types';

export const PROJECTIONS = ['globe', 'mercator'] as const;

/** 'globe' is Mercator, too, when zoomed in. */
export type Projection = (typeof PROJECTIONS)[number];

export interface View3dSettings {
	projection: Projection;
	/** The map can be tilted with two fingers. */
	isTiltEnabled: boolean;
	/** The map can be rotated with two fingers. */
	isRotationEnabled: boolean;
	/** The ground is drawn with its heights. */
	isTerrainEnabled: boolean;
	/** Only for the look: 1 is true to scale. */
	heightMultiplier: number;
}

export interface View3dState extends SliceSettingsBase, View3dSettings {
	/**
	 * Runtime only. Terrain and globe are not drawn in spite of the settings,
	 * because the last start with them failed or the memory ran low. Until the
	 * next start, or until the user chooses one of them again.
	 */
	isSuspended: boolean;
}

export const HEIGHT_MULTIPLIER_MIN = 1;
export const HEIGHT_MULTIPLIER_MAX = 3;

export const isValidHeightMultiplier = (value: number) =>
	value >= HEIGHT_MULTIPLIER_MIN && value <= HEIGHT_MULTIPLIER_MAX;

export const initialSettings: View3dSettings = {
	projection: 'globe',
	isTiltEnabled: true,
	isRotationEnabled: true,
	isTerrainEnabled: true,
	heightMultiplier: 1,
};

const initialState: View3dState = {
	initialized: false,
	...initialSettings,
	isSuspended: false,
};

export const view3dSlice = createSlice({
	name: 'view3d',
	initialState,
	reducers: {
		setInitialized: (state, action: PayloadAction<boolean>) => {
			state.initialized = action.payload;
		},
		setProjection: (state, action: PayloadAction<Projection>) => {
			state.projection = action.payload;
			if (action.payload === 'globe') {
				state.isSuspended = false;
			}
		},
		setIsTiltEnabled: (state, action: PayloadAction<boolean>) => {
			state.isTiltEnabled = action.payload;
		},
		setIsRotationEnabled: (state, action: PayloadAction<boolean>) => {
			state.isRotationEnabled = action.payload;
		},
		setIsTerrainEnabled: (state, action: PayloadAction<boolean>) => {
			state.isTerrainEnabled = action.payload;
			if (action.payload) {
				state.isSuspended = false;
			}
		},
		setHeightMultiplier: (state, action: PayloadAction<number>) => {
			if (isValidHeightMultiplier(action.payload)) {
				// Steps of 0.1
				state.heightMultiplier = Math.round(action.payload * 10) / 10;
			}
		},
		suspend: (state) => {
			state.isSuspended = true;
		},
	},
});

export const {
	setInitialized,
	setProjection,
	setIsTiltEnabled,
	setIsRotationEnabled,
	setIsTerrainEnabled,
	setHeightMultiplier,
	suspend,
} = view3dSlice.actions;

export default view3dSlice.reducer;
