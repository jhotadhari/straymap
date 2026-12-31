/**
 * Internal dependencies
 */
import { RootState } from '../../store/store';

export const selectInitialized = (state: RootState) => state.downloads.initialized;

export const selectItems = (state: RootState) => state.downloads.items;

export const selectInstalled = (state: RootState) => state.downloads.installed;

export const selectCompleted = (state: RootState) => state.downloads.completed;

export const selectVolume = (state: RootState) => state.downloads.volume;
