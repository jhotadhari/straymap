/**
 * External dependencies
 */
import { AppState, type AppStateStatus, DeviceEventEmitter } from 'react-native';
import { setHillshadingMemoryDefaults, setNativeBufferPoolLimit } from 'react-native-mapsforge-vtm';

/**
 * Internal dependencies
 */
import NativeBackgroundMemoryModule from '../../specs/NativeBackgroundMemoryModule';
import { logError } from '../../lib/utils';
import { mapMemoryService } from '../../lib/MapMemoryService';
import { store } from '../../store/store';
import { selectMapsforgeGeneral } from './selectors';
import { selectIsRecording } from '../trackRecording/selectors';

/**
 * Background tile-cache memory manager (process-scoped, like
 * gnss/gnssModuleController).
 *
 * Android destroys hidden activities of memory-hungry apps under memory
 * pressure (`wm_destroy_activity … low-mem`) — straymap's map tile
 * caches (~hundreds of MB native heap + GL) made it the top reclaim
 * target.  The process survives (foreground service while recording)
 * but the activity dies and the UI remounts on return.
 *
 * This manager shrinks the in-memory tile caches while backgrounded:
 *
 * - Recording active: keep the last viewport warm for the configured
 *   timeout (short screen-offs stay instant), then prune to a
 *   viewport-sized budget.
 * - No recording: prune immediately — Android may freeze the process, and
 *   there is nothing to return to quickly.
 * - Low memory while backgrounded: clear everything as a last resort
 *   against the activity destroy.
 *
 * The time and the low memory come from the native BackgroundMemoryModule:
 * JS timers stand still in the background, and React Native sends
 * 'memoryWarning' only on iOS. Both only if the setting is on.
 *
 * On-disk caches (mapsforge files, mbtiles, hillshading, downloaded
 * raster tiles) are never touched; the recording path (GNSS → DB) and
 * the GnssModule's separate DEM reader are unaffected.
 */

/** Per-layer tile budget — roughly one visible viewport of tiles. */
const PRUNE_BUDGET_TILES = 48;

/** Cap for vtm's NativeBufferPool (bytes kept pooled between frames). */
const NATIVE_BUFFER_POOL_MAX_BYTES = 16 * 1024 * 1024;

/** Cap for live hillshading bitmaps (MB; ~5.8 MB per 2402² ALPHA_8 tile). */
const HILLSHADING_CACHE_MAX_MB = 64;

let initialized = false;
let appState: AppStateStatus = AppState.currentState;

const pruneNow = (): void => {
	const handle = mapMemoryService.getHandle();
	if (!handle) {
		return;
	}
	handle.pruneTileMemoryCache(PRUNE_BUDGET_TILES).catch((err) => {
		logError('baseMap/mapMemoryManager.prune', err);
	});
};

const clearNow = (): void => {
	const handle = mapMemoryService.getHandle();
	if (!handle) {
		return;
	}
	handle.clearTileMemoryCache().catch((err) => {
		logError('baseMap/mapMemoryManager.clear', err);
	});
};

const isEnabled = (): boolean => selectMapsforgeGeneral(store.getState()).backgroundPrune;

const schedulePrune = (): void => {
	const { backgroundPruneTimeoutMin } = selectMapsforgeGeneral(store.getState());
	NativeBackgroundMemoryModule.startTimer(Math.max(1, backgroundPruneTimeoutMin) * 60_000);
};

/**
 * Register the process-scoped AppState listeners.  Called from AppView
 * on every surface mount; the guard makes it a one-time registration
 * (listeners must survive activity re-creation).
 */
export const initMapMemoryManager = (): void => {
	if (initialized) {
		return;
	}
	initialized = true;

	// Bound vtm's peak-hold GL upload buffer pool (direct buffers live on
	// the Java heap on Android — a heap dump showed 58 MB pinned after
	// panning across regions). 16 MB matches vtm's own VBO budget
	// (BufferObject.LIMIT_BUFFERS); bigger uploads just re-allocate.
	setNativeBufferPoolLimit(NATIVE_BUFFER_POOL_MAX_BYTES).catch((err) => {
		logError('baseMap/mapMemoryManager.bufferPoolLimit', err);
	});

	// Hillshading bitmaps are ALPHA_8 native bitmaps; mapsforge's cache
	// evicts them without recycle() and its byte cap doesn't count
	// in-flight renders. Recycling caps native heap (heap dumps showed
	// 1.0-1.2 GB of dead hillshading bitmaps after high-zoom mountain
	// swiping). Must be set before the hillshading layer mounts.
	setHillshadingMemoryDefaults({
		recycleEvictedBitmaps: true,
		hgtMemoryCacheMaxMb: HILLSHADING_CACHE_MAX_MB,
	}).catch((err) => {
		logError('baseMap/mapMemoryManager.hillshadingMemory', err);
	});

	AppState.addEventListener('change', (nextState) => {
		const wasBackground = appState === 'background';
		appState = nextState;

		if (nextState === 'background') {
			if (!isEnabled()) {
				return;
			}
			if (selectIsRecording(store.getState())) {
				schedulePrune();
			} else {
				pruneNow();
			}
		} else if (nextState === 'active' && wasBackground) {
			NativeBackgroundMemoryModule.cancelTimer();
		}
	});

	// Never touch the visible map: an event can arrive just after the return.
	// Not `appState`, which misses what changed before the listener above.
	const isInBackground = () => AppState.currentState === 'background';
	DeviceEventEmitter.addListener('backgroundMemoryTimeout', () => {
		if (isInBackground()) {
			pruneNow();
		}
	});
	DeviceEventEmitter.addListener('backgroundMemoryLow', () => {
		if (isInBackground() && isEnabled()) {
			clearNow();
		}
	});
};
