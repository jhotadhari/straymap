/**
 * Internal dependencies
 */
import { RootState } from '../../store/store';

export const selectInitialized = (state: RootState) => state.view3d.initialized;

export const selectProjection = (state: RootState) =>
	state.view3d.sessionOverrides.projection ?? state.view3d.projection;

export const selectIsTiltEnabled = (state: RootState) =>
	state.view3d.sessionOverrides.isTiltEnabled ?? state.view3d.isTiltEnabled;

export const selectIsRotationEnabled = (state: RootState) =>
	state.view3d.sessionOverrides.isRotationEnabled ?? state.view3d.isRotationEnabled;

export const selectIsTerrainEnabled = (state: RootState) =>
	state.view3d.sessionOverrides.isTerrainEnabled ?? state.view3d.isTerrainEnabled;

export const selectHeightMultiplier = (state: RootState) => state.view3d.heightMultiplier;

export const selectIsSuspended = (state: RootState) => state.view3d.isSuspended;

/** Whether the terrain is really drawn, not only switched on. */
export const selectIsTerrainShown = (state: RootState) =>
	selectIsTerrainEnabled(state) && !state.view3d.isSuspended;

/** Whether the map really becomes a globe when zoomed out. */
export const selectIsGlobeShown = (state: RootState) =>
	selectProjection(state) === 'globe' && !state.view3d.isSuspended;
