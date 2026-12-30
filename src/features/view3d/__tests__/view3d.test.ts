/**
 * External dependencies
 */
import DefaultPreference from 'react-native-default-preference';

/**
 * Internal dependencies
 */
import reducer, {
	hideTerrain,
	setHeightMultiplier,
	setIsActive,
	setIsEnabled,
	setRotateIn2d,
	View3dState,
} from '../slice';
import { isNorthUp } from '../utils';
import { selectIsRotationEnabled } from '../selectors';
import { initializeFromStorage } from '../connectStorage';

jest.mock('react-native-default-preference', () => ({
	__esModule: true,
	default: { get: jest.fn(), set: jest.fn(), clear: jest.fn() },
}));
jest.mock('../../../store/listenerMiddleware', () => ({ startAppListening: jest.fn() }));
jest.mock('../../../lib/utils', () => ({ logError: jest.fn() }));

const reduce = (...actions: any[]): View3dState =>
	actions.reduce(reducer, undefined as unknown as View3dState) as View3dState;

describe('view3d slice', () => {
	it('is off and true to scale at first', () => {
		const state = reduce({ type: '@@INIT' });
		expect(state.isEnabled).toBe(false);
		expect(state.isActive).toBe(false);
		expect(state.heightMultiplier).toBe(1);
	});

	it('needs the experimental setting', () => {
		expect(reduce(setIsActive(true)).isActive).toBe(false);
		expect(reduce(setIsEnabled(true), setIsActive(true)).isActive).toBe(true);
		expect(reduce(setIsEnabled(true), setIsActive(true), setIsEnabled(false)).isActive).toBe(
			false
		);
	});

	it('shows the terrain until the map is seen from above again', () => {
		const off = reduce(setIsEnabled(true), setIsActive(true), setIsActive(false));
		expect(off.isTerrainShown).toBe(true);
		expect(reducer(off, hideTerrain()).isTerrainShown).toBe(false);
		// Switched on again in the meantime
		const on = reducer(off, setIsActive(true));
		expect(reducer(on, hideTerrain()).isTerrainShown).toBe(true);
	});

	it('takes multipliers from 1 to 3 in steps of 0.1', () => {
		expect(reduce(setHeightMultiplier(1.26)).heightMultiplier).toBe(1.3);
		expect(reduce(setHeightMultiplier(0.5)).heightMultiplier).toBe(1);
		expect(reduce(setHeightMultiplier(3.1)).heightMultiplier).toBe(1);
	});
});

describe('view3d position', () => {
	it('knows when north is up', () => {
		expect(
			[
				0,
				0.5,
				-0.5,
				359.6,
				360,
			].every(isNorthUp)
		).toBe(true);
		expect(
			[
				2,
				-2,
				180,
				358,
			].some(isNorthUp)
		).toBe(false);
	});

	it('can be turned in 3D, and in 2D only with the setting', () => {
		const isEnabled = (...actions: any[]) =>
			selectIsRotationEnabled({ view3d: reduce({ type: '@@INIT' }, ...actions) } as any);
		expect(isEnabled()).toBe(false);
		expect(isEnabled(setIsEnabled(true), setIsActive(true))).toBe(true);
		expect(isEnabled(setIsEnabled(true), setIsActive(true), setIsActive(false))).toBe(false);
		expect(isEnabled(setRotateIn2d(true))).toBe(true);
	});
});

describe('view3d start', () => {
	const start = async (stored: object, starting?: string) => {
		const preference = DefaultPreference as unknown as { [key: string]: jest.Mock };
		preference.set!.mockReset().mockResolvedValue(undefined);
		preference.clear!.mockReset().mockResolvedValue(undefined);
		preference
			.get!.mockReset()
			.mockImplementation(async (key: string) =>
				key === 'view3dStarting' ? starting : JSON.stringify(stored)
			);
		let view3d = reduce({ type: '@@INIT' });
		await initializeFromStorage({
			getState: () => ({ view3d }),
			dispatch: (action: any) => {
				view3d = reducer(view3d, action);
			},
		} as any);
		return { view3d, preference };
	};
	const stored = { isEnabled: true, isActive: true };

	it('is in 2D unless the setting says otherwise', async () => {
		expect((await start(stored)).view3d.isActive).toBe(false);
	});

	it('is in 3D with the setting, and remembers that it is starting', async () => {
		const { view3d, preference } = await start({ ...stored, restoreOnStart: true });
		expect(view3d.isActive).toBe(true);
		expect(view3d.initialized).toBe(true);
		expect(preference.set).toHaveBeenCalledWith('view3dStarting', 'true');
	});

	it('is in 2D after a start that failed', async () => {
		const { view3d, preference } = await start({ ...stored, restoreOnStart: true }, 'true');
		expect(view3d.isActive).toBe(false);
		expect(view3d.initialized).toBe(true);
		expect(preference.clear).toHaveBeenCalledWith('view3dStarting');
	});
});
