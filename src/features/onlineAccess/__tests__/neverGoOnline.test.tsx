/**
 * "Never go online" stops the online map layer.
 */

/**
 * External dependencies
 */
import React from 'react';
import { act, create } from 'react-test-renderer';

/**
 * Internal dependencies
 */
import LayerRendererOnlineRasterXYZ from '../../baseMap/mapComponents/BaseMap/LayerRendererOnlineRasterXYZ';

let mockNeverGoOnline = false;

jest.mock('../../../store/hooks', () => ({ useAppSelector: () => mockNeverGoOnline }));
jest.mock('../selectors', () => ({ selectNeverGoOnline: jest.fn() }));
jest.mock('react-native-mapsforge-vtm', () => ({ LayerBitmapTile: 'LayerBitmapTile' }));
jest.mock('../../baseMap/utils', () => ({
	stringifyProp: (value: string) => value,
	resolveCacheDirBase: () => '/cache',
}));
jest.mock('../../baseMap/mapComponents/BaseMap/useLayerChangeCallback', () => ({
	__esModule: true,
	default: () => () => {},
}));
jest.mock('../../baseMap/mapComponents/BaseMap/useMakeLayerBusy', () => ({
	useMakeLayerBusy: () => {},
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const layer = {
	key: 'layer',
	name: '',
	type: 'online-raster-xyz',
	visible: true,
	options: { url: 'https://example.org/{Z}/{X}/{Y}.png' },
};

const render = () => {
	let renderer!: ReturnType<typeof create>;
	act(() => {
		renderer = create(
			<LayerRendererOnlineRasterXYZ
				layer={layer}
				onLayerChange={() => {}}
			/>
		);
	});
	const count = renderer.root.findAllByType('LayerBitmapTile' as never).length;
	act(() => renderer.unmount());
	return count;
};

describe('the online map layer', () => {
	it.each([
		[false, 1],
		[true, 0],
	])('with "Never go online" %s is drawn %s times', (neverGoOnline, times) => {
		mockNeverGoOnline = neverGoOnline;
		expect(render()).toBe(times);
	});
});
