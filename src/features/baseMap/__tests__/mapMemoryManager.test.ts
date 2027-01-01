/**
 * When the tiles of the map are freed in the background.
 */

/**
 * External dependencies
 */
import { AppState, DeviceEventEmitter } from 'react-native';

/**
 * Internal dependencies
 */
import NativeBackgroundMemoryModule from '../../../specs/NativeBackgroundMemoryModule';
import { initMapMemoryManager } from '../mapMemoryManager';

const mockHandle = {
	pruneTileMemoryCache: jest.fn().mockResolvedValue(undefined),
	clearTileMemoryCache: jest.fn().mockResolvedValue(undefined),
};
let mockIsRecording = false;
let mockGeneral = { backgroundPrune: true, backgroundPruneTimeoutMin: 3 };

jest.mock('react-native-mapsforge-vtm', () => ({
	setHillshadingMemoryDefaults: jest.fn().mockResolvedValue(undefined),
	setNativeBufferPoolLimit: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../../lib/MapMemoryService', () => ({
	mapMemoryService: { getHandle: () => mockHandle },
}));
jest.mock('../../../lib/utils', () => ({ logError: jest.fn() }));
jest.mock('../../../store/store', () => ({ store: { getState: () => ({}) } }));
jest.mock('../selectors', () => ({ selectMapsforgeGeneral: () => mockGeneral }));
jest.mock('../../trackRecording/selectors', () => ({ selectIsRecording: () => mockIsRecording }));

let changeAppState: (state: string) => void;

beforeAll(() => {
	const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation(((
		event: string,
		listener: any
	) => {
		event === 'change' &&
			(changeAppState = (state) => {
				(AppState as any).currentState = state;
				listener(state);
			});
		return { remove: jest.fn() };
	}) as any);
	initMapMemoryManager();
	spy.mockRestore();
});

beforeEach(() => {
	mockIsRecording = false;
	mockGeneral = { backgroundPrune: true, backgroundPruneTimeoutMin: 3 };
	changeAppState('active');
	jest.clearAllMocks();
});

const expectFreed = (pruned: number, cleared: number) => {
	expect(mockHandle.pruneTileMemoryCache).toHaveBeenCalledTimes(pruned);
	expect(mockHandle.clearTileMemoryCache).toHaveBeenCalledTimes(cleared);
};

it('prunes at once without a recording', () => {
	changeAppState('background');
	expectFreed(1, 0);
	expect(NativeBackgroundMemoryModule.startTimer).not.toHaveBeenCalled();
});

it('waits for the native timer during a recording', () => {
	mockIsRecording = true;
	changeAppState('background');
	expectFreed(0, 0);
	expect(NativeBackgroundMemoryModule.startTimer).toHaveBeenCalledWith(180_000);
	DeviceEventEmitter.emit('backgroundMemoryTimeout');
	expectFreed(1, 0);
});

it('clears on low memory in the background', () => {
	mockIsRecording = true;
	changeAppState('background');
	DeviceEventEmitter.emit('backgroundMemoryLow');
	expectFreed(0, 1);
});

it('never touches the visible map', () => {
	mockIsRecording = true;
	changeAppState('background');
	changeAppState('active');
	expect(NativeBackgroundMemoryModule.cancelTimer).toHaveBeenCalled();
	DeviceEventEmitter.emit('backgroundMemoryTimeout');
	DeviceEventEmitter.emit('backgroundMemoryLow');
	expectFreed(0, 0);
});

it('does nothing when it is switched off', () => {
	mockGeneral.backgroundPrune = false;
	changeAppState('background');
	mockIsRecording = true;
	changeAppState('active');
	changeAppState('background');
	DeviceEventEmitter.emit('backgroundMemoryLow');
	expectFreed(0, 0);
	expect(NativeBackgroundMemoryModule.startTimer).not.toHaveBeenCalled();
});
