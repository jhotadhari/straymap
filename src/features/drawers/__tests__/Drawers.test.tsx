/**
 * After a start both side drawers are closed, also on a narrow screen, where
 * they are narrower than DRAWER_WIDTH. With the real useDrawerState.
 */

/**
 * External dependencies
 */
import React, { createRef } from 'react';
import { BackHandler, Dimensions } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

/**
 * Internal dependencies
 */
import Drawers from '../appOverlays/Drawers';
import { AppContext } from '../../../Context';
import { getDrawerHandle } from '../../../lib/drawerHandles';

jest.mock('../components/Drawer', () => 'Drawer');
jest.mock('../components/controls/DrawerControlModal', () => 'DrawerControlModal');
// No page is open. The app's hooks import every feature.
jest.mock('../../../store/hooks', () => ({
	useAppSelector: () => [],
}));
jest.mock('react-native-reanimated', () => {
	const { useState } = require('react');
	return {
		useSharedValue: (value: number) => useState(() => ({ value }))[0],
		useAnimatedStyle: () => ({}),
		useAnimatedReaction: () => {},
		runOnJS: (callback: unknown) => callback,
		makeMutable: (value: number) => ({ value }),
	};
});
jest.mock('react-native-gesture-handler', () => {
	const gesture: any = new Proxy({}, { get: () => () => gesture });
	return { Gesture: { Pan: () => gesture } };
});

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

/** 411 dp and a bit, as 1080 px at 2.625 give: the drawers are two thirds of it. */
const WIDTH = 1080 / 2.625;

let renderer: ReactTestRenderer;

beforeEach(() => {
	jest.spyOn(Dimensions, 'get').mockReturnValue({
		width: WIDTH,
		height: 900,
		scale: 1,
		fontScale: 1,
	});
});

afterEach(() => act(() => renderer.unmount()));

it('starts with both drawers fully closed, so back is not taken', async () => {
	const addEventListener = jest.spyOn(BackHandler, 'addEventListener');
	const drawerControlsRef = createRef<any>();
	await act(async () => {
		renderer = create(
			<AppContext.Provider value={{ drawerControlsRef, drawerGestureRef: {} } as any}>
				<Drawers />
			</AppContext.Provider>
		);
	});

	const width = (WIDTH * 2) / 3;
	expect(drawerControlsRef.current.left.translationX.value).toBe(-width);
	expect(drawerControlsRef.current.right.translationX.value).toBe(width);
	expect(getDrawerHandle('left')!.getIsFullyCollapsed()).toBe(true);
	expect(getDrawerHandle('right')!.getIsFullyCollapsed()).toBe(true);
	const back = addEventListener.mock.calls[addEventListener.mock.calls.length - 1]![1];
	expect(back({} as never)).toBeFalsy();

	await act(async () => {
		getDrawerHandle('left')!.expand(true);
	});
	expect(getDrawerHandle('left')!.getIsFullyCollapsed()).toBe(false);
	await act(async () => {
		getDrawerHandle('left')!.expand(false);
	});
	expect(getDrawerHandle('left')!.getIsFullyCollapsed()).toBe(true);
});
