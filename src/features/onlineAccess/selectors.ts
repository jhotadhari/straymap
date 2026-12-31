/**
 * Internal dependencies
 */
import { RootState } from '../../store/store';

export const selectInitialized = (state: RootState) => state.onlineAccess.initialized;

export const selectNeverGoOnline = (state: RootState) => state.onlineAccess.neverGoOnline;
