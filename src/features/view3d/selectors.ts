/**
 * Internal dependencies
 */
import { RootState } from '../../store/store';

export const selectInitialized = (state: RootState) => state.view3d.initialized;

export const selectIsEnabled = (state: RootState) => state.view3d.isEnabled;

export const selectIsActive = (state: RootState) => state.view3d.isActive;

export const selectIsTerrainShown = (state: RootState) => state.view3d.isTerrainShown;

export const selectNorthUpFromAbove = (state: RootState) => state.view3d.northUpFromAbove;

export const selectRestoreOnStart = (state: RootState) => state.view3d.restoreOnStart;

export const selectGlobe = (state: RootState) => state.view3d.globe;

export const selectHeightMultiplier = (state: RootState) => state.view3d.heightMultiplier;

/** Whether the map can be turned with two fingers. */
export const selectIsRotationEnabled = (state: RootState) =>
	state.view3d.isActive || !state.view3d.northUpFromAbove;
