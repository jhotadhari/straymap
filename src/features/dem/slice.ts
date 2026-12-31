/**
 * External dependencies
 */
import { createSlice } from '@reduxjs/toolkit';

export interface DemState {
	/** Goes up when elevation files were added, to read the folder again. */
	revision: number;
}

export const demSlice = createSlice({
	name: 'dem',
	initialState: { revision: 0 } as DemState,
	reducers: {
		reloadDem: (state) => {
			state.revision += 1;
		},
	},
});

export const { reloadDem } = demSlice.actions;

export default demSlice.reducer;
