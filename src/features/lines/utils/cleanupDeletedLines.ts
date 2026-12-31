/**
 * Internal dependencies
 */
import type { AppThunk } from '../../../store/store';
import { dbConnection } from '../../dbLoader/DBConnection';
import { closeFullscreenChart, removeChartSettings } from '../../chart/slice';
import { selectFullscreenLineId } from '../../chart/selectors';
import { getChartSourceKey } from '../../chart/types';
import { clearFollowingIfMatches } from '../../lineFollow/slice';
import { setLastRecordedLineId, setPausedLineId } from '../../trackRecording/slice';
import { selectLastRecordedLineId, selectPausedLineId } from '../../trackRecording/selectors';
import { invalidateTrackSummaryQueries } from '../../trackRecording/db/queryFns';
import {
	invalidateLineGeomQueries,
	invalidateLinesQueries,
	invalidateTagsTable,
} from '../db/queryFns';
import { removeChartLines, removeLineColors, removeLineRamps } from '../slice';

/**
 * Call after lines were deleted from the database: refreshes the queries and
 * drops everything in the store which refers to them. Removing them from the
 * map is up to the caller.
 */
export const cleanupDeletedLines =
	(deletedIds: number[]): AppThunk<Promise<void>> =>
	async (dispatch, getState) => {
		await invalidateLinesQueries(dbConnection.queryClient!);
		await invalidateLineGeomQueries(dbConnection.queryClient!);
		invalidateTagsTable(dbConnection.queryClient!);
		// The tracking drawer's idle-stats query is cached — the
		// invalidation above doesn't reach it, and after the id is
		// cleared below it would disable itself while stale.
		await invalidateTrackSummaryQueries(dbConnection.queryClient!);
		// Prune chart state only after the lines are actually gone:
		// the derived bottom-drawer chart entries and their persisted
		// settings must not survive the line (chartLines is persisted,
		// so without this the stale entries come back after a restart).
		dispatch(removeChartLines(deletedIds));
		dispatch(removeChartSettings(deletedIds.map(getChartSourceKey.line)));
		dispatch(removeChartSettings(deletedIds.map(getChartSourceKey.fullscreen)));
		// A followed line can't survive deletion — clear it.
		dispatch(clearFollowingIfMatches(deletedIds));
		const fullscreenLineId = selectFullscreenLineId(getState());
		if (fullscreenLineId != null && deletedIds.includes(fullscreenLineId)) {
			dispatch(closeFullscreenChart());
		}
		// Keep lineColors from accumulating entries for deleted lines.
		dispatch(removeLineColors(deletedIds));
		// Same for user-assigned colour ramps.
		dispatch(removeLineRamps(deletedIds));
		// A deleted line can't stay parked as the paused recording
		// line — release the paused mode. Belt-and-braces: the
		// setSelected listener in trackRecording already releases
		// it when the line is removed from the map, but this also
		// covers deletes where no selected-set change happened.
		const pausedLineId = selectPausedLineId(getState());
		if (pausedLineId != null && deletedIds.includes(pausedLineId)) {
			dispatch(setPausedLineId(null));
		}
		// Deleting the last recorded line clears the tracking
		// drawer's idle "last recording" (stats + Continue-last
		// menu) — it must not fall back to an older recorded
		// line. The field is persisted, so the cleared state
		// also survives restarts.
		const lastRecordedLineId = selectLastRecordedLineId(getState());
		if (lastRecordedLineId != null && deletedIds.includes(lastRecordedLineId)) {
			dispatch(setLastRecordedLineId(null));
		}
	};
