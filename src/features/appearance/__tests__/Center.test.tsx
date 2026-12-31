/**
 * How the cursor is drawn for each choice of "In 3D".
 */

/**
 * External dependencies
 */
import React from 'react';
import { act, create } from 'react-test-renderer';

/**
 * Internal dependencies
 */
import Center from '../appOverlays/Center';
import { AppContext, AppContextType, MapContext, MapContextType } from '../../../Context';
import { CursorIn3d } from '../types';

let mockIn3d: CursorIn3d | undefined;
let mockLook = { iconSource: 'target', size: 25, color: '#f00' };
let mockTextureCount = 0;

jest.mock('../../../store/hooks', () => ({
	useAppSelector: () => ({ ...mockLook, in3d: mockIn3d }),
}));
jest.mock('../../drawers/hooks/useBottomDrawerAwareHeights', () => ({
	__esModule: true,
	default: () => ({ animatedHeight: {} }),
}));
jest.mock('react-native-mapsforge-vtm', () => ({ TerrainCursor: 'TerrainCursor' }));
jest.mock('react-native-paper', () => ({ Icon: 'Icon' }));
jest.mock('react-native-svg', () => ({ SvgXml: 'SvgXml' }));
jest.mock('react-native-fs', () => ({ readFile: jest.fn() }));
jest.mock('react-native-reanimated', () => {
	const { createElement, useEffect } = jest.requireActual('react');
	const View = (props: { renderToHardwareTextureAndroid?: boolean }) => {
		// Once per native view
		useEffect(() => {
			if (props.renderToHardwareTextureAndroid) {
				mockTextureCount++;
			}
			// eslint-disable-next-line react-hooks/exhaustive-deps
		}, []);
		return createElement('AnimatedView', props);
	};
	return {
		__esModule: true,
		default: { View },
		makeMutable: (value: unknown) => ({ value }),
		useAnimatedStyle: (getStyle: () => object) => getStyle(),
	};
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const position = { tiltSv: { value: 50 }, viewportWidthSv: { value: 400 } };

let renderer: ReturnType<typeof create> | undefined;

const getTree = () => (
	<AppContext.Provider value={{ mapViewNativeNodeHandle: 7 } as unknown as AppContextType}>
		<MapContext.Provider
			value={{ mapPositionSvRef: { current: position } } as unknown as MapContextType}
		>
			<Center />
		</MapContext.Provider>
	</AppContext.Provider>
);

const update = () => act(() => renderer!.update(getTree()));

const render = (in3d?: CursorIn3d) => {
	mockIn3d = in3d;
	act(() => {
		renderer = create(getTree());
	});
	const root = renderer!.root;
	return {
		icons: root.findAllByType('Icon' as never).length,
		isTilted: JSON.stringify(renderer!.toJSON()).includes('rotateX'),
		onGround: root
			.findAllByType('TerrainCursor' as never)
			.map(({ props }) => props.nativeNodeHandle),
	};
};

describe('Center', () => {
	beforeEach(() => {
		mockLook = { iconSource: 'target', size: 25, color: '#f00' };
		mockTextureCount = 0;
	});

	it('lies flat by default', () => {
		expect(render()).toEqual({ icons: 1, isTilted: true, onGround: [] });
		expect(render('flat')).toEqual({ icons: 1, isTilted: true, onGround: [] });
	});

	it('stands upright', () => {
		expect(render('upright')).toEqual({ icons: 1, isTilted: false, onGround: [] });
	});

	it('is handed to the map when projected, and lies flat until the map shows it', () => {
		expect(render('projected')).toEqual({ icons: 1, isTilted: true, onGround: [7] });
	});

	it.each([
		{ color: '#00f' },
		{ size: 40 },
		{ iconSource: 'target-variant' },
	])('gets a new texture for %p', (change) => {
		render('flat');
		expect(mockTextureCount).toBe(1);
		update();
		expect(mockTextureCount).toBe(1);
		mockLook = { ...mockLook, ...change };
		update();
		expect(mockTextureCount).toBe(2);
	});

	it('is no texture when it is a file, which is loaded later', () => {
		mockLook = { ...mockLook, iconSource: '/cursor/a.png' };
		render('flat');
		expect(mockTextureCount).toBe(0);
	});
});
