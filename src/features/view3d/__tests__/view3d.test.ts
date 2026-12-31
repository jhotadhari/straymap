/**
 * External dependencies
 */
import DefaultPreference from 'react-native-default-preference';

/**
 * Internal dependencies
 */
import reducer, {
	setHeightMultiplier,
	setIsRotationEnabled,
	setIsTerrainEnabled,
	setIsTiltEnabled,
	setProjection,
	suspend,
	View3dState,
} from '../slice';
import { isNorthUp } from '../utils';
import { selectIsGlobeShown, selectIsTerrainShown } from '../selectors';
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
	it('has everything on and is true to scale at first', () => {
		expect(reduce({ type: '@@INIT' })).toMatchObject({
			projection: 'globe',
			isTiltEnabled: true,
			isRotationEnabled: true,
			isTerrainEnabled: true,
			heightMultiplier: 1,
		});
	});

	it('switches everything on its own', () => {
		const view3d = reduce(setIsTerrainEnabled(false));
		expect(view3d.isTiltEnabled).toBe(true);
		expect(selectIsTerrainShown({ view3d } as any)).toBe(false);
		expect(selectIsGlobeShown({ view3d } as any)).toBe(true);
		const flat = reduce(setProjection('mercator'), setIsTiltEnabled(false));
		expect(flat.isRotationEnabled).toBe(true);
		expect(reduce(setIsRotationEnabled(false)).isTiltEnabled).toBe(true);
		expect(selectIsTerrainShown({ view3d: flat } as any)).toBe(true);
		expect(selectIsGlobeShown({ view3d: flat } as any)).toBe(false);
	});

	it('leaves out terrain and globe when suspended, and keeps the settings', () => {
		const view3d = reduce(suspend());
		expect(view3d).toMatchObject({ projection: 'globe', isTerrainEnabled: true });
		expect(selectIsTerrainShown({ view3d } as any)).toBe(false);
		expect(selectIsGlobeShown({ view3d } as any)).toBe(false);
	});

	it('stays suspended until the next start', () => {
		expect(
			reduce(suspend(), setIsTerrainEnabled(true), setProjection('globe')).isSuspended
		).toBe(true);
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
});

describe('view3d start', () => {
	const start = async (stored?: object | string, starting?: string) => {
		const preference = DefaultPreference as unknown as { [key: string]: jest.Mock };
		preference.set!.mockReset().mockResolvedValue(undefined);
		preference.clear!.mockReset().mockResolvedValue(undefined);
		preference
			.get!.mockReset()
			.mockImplementation(async (key: string) =>
				key === 'view3dStarting'
					? starting
					: typeof stored === 'string'
						? stored
						: stored && JSON.stringify(stored)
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
	it('remembers that it is starting, also without stored settings', async () => {
		const { view3d, preference } = await start();
		expect(view3d.initialized).toBe(true);
		expect(view3d.isSuspended).toBe(false);
		expect(preference.set).toHaveBeenCalledWith('view3dStarting', 'true');
	});

	it('guards the start also when the settings can not be read', async () => {
		const { view3d, preference } = await start('{broken');
		expect(view3d.initialized).toBe(true);
		expect(preference.set).toHaveBeenCalledWith('view3dStarting', 'true');
		expect((await start('{broken', 'true')).view3d.isSuspended).toBe(true);
	});

	it('takes the stored settings', async () => {
		const stored = {
			projection: 'mercator',
			isTiltEnabled: false,
			isRotationEnabled: false,
			isTerrainEnabled: false,
			heightMultiplier: 2,
		};
		const { view3d, preference } = await start(stored);
		expect(view3d).toMatchObject(stored);
		// Nothing that could fail
		expect(preference.set).not.toHaveBeenCalled();
	});

	it('ignores a projection it does not know', async () => {
		expect((await start({ projection: 'peters' })).view3d.projection).toBe('globe');
	});

	it('leaves out terrain and globe after a start that failed', async () => {
		const { view3d, preference } = await start({ isTerrainEnabled: true }, 'true');
		expect(view3d.isSuspended).toBe(true);
		expect(view3d.initialized).toBe(true);
		expect(preference.clear).toHaveBeenCalledWith('view3dStarting');
	});
});
