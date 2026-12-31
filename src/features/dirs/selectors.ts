/**
 * Internal dependencies
 */
import { RootState } from '../../store/store';
import { DirInfoMap } from './types';

export const selectInitialized = (state: RootState) => state.dirs.initialized;

export const selectAppDirs = (state: RootState) => state.dirs.appDirs;

export const selectDirsInfoCache = (state: RootState) => state.dirs.dirInfoCache;

export const selectDirsInfoCacheEntry = (state: RootState, id: string) =>
	state.dirs.dirInfoCache[id] as DirInfoMap | undefined;

export const selectCacheDirsCache = (state: RootState) => state.dirs.cacheDirsCache;
