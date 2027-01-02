/**
 * Each visible dialog counts once, and takes back only itself.
 */

/**
 * External dependencies
 */
import React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

/**
 * Internal dependencies
 */
import ModalWrapper from '../ModalWrapper';
import { AppContext } from '../../../../Context';
import { getIsDialogOpen, registerOpenDialog } from '../../../../lib/openDialogs';

jest.mock('../../../../compose/useKeyboardShown', () => () => ({
	keyboardShown: false,
	keyboardScreenY: 0,
}));
jest.mock('../../../../Context', () => ({
	AppContext: require('react').createContext({}),
}));
jest.mock('@react-native-community/blur', () => ({ BlurView: 'BlurView' }));
jest.mock('react-native-paper', () => ({
	Text: 'Text',
	Icon: 'Icon',
	useTheme: () => ({ colors: {}, fonts: {} }),
}));
jest.mock('react-native-reanimated', () => {
	const { View } = require('react-native');
	return {
		__esModule: true,
		default: { View },
		Easing: { inOut: () => 0, quad: 0 },
		ReduceMotion: {},
		useSharedValue: (value: number) => ({ value }),
		useAnimatedStyle: () => ({}),
		withTiming: (value: number) => value,
	};
});

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const dialog = (visible: boolean) => (
	<AppContext.Provider value={{} as any}>
		<ModalWrapper
			visible={visible}
			onDismiss={() => {}}
			headerLabel=""
			hasBackButton={false}
		/>
	</AppContext.Provider>
);

const render = async (visible: boolean) => {
	let renderer: ReactTestRenderer;
	await act(async () => {
		renderer = create(dialog(visible));
	});
	return renderer!;
};

const update = (renderer: ReactTestRenderer, visible: boolean) =>
	act(async () => renderer.update(dialog(visible)));

const unmount = (renderer: ReactTestRenderer) => act(async () => renderer.unmount());

it('counts a dialog only while it is visible', async () => {
	const hidden = await render(false);
	expect(getIsDialogOpen()).toBe(false);
	await update(hidden, true);
	expect(getIsDialogOpen()).toBe(true);
	await update(hidden, false);
	expect(getIsDialogOpen()).toBe(false);
	await unmount(hidden);
});

it('keeps the dialog of a new mount when the old one unmounts while visible', async () => {
	const first = await render(true);
	const second = await render(true);
	await unmount(first);
	expect(getIsDialogOpen()).toBe(true);
	await unmount(second);
	expect(getIsDialogOpen()).toBe(false);
});

it('takes back a dialog only once', () => {
	const first = registerOpenDialog();
	const second = registerOpenDialog();
	first();
	first();
	expect(getIsDialogOpen()).toBe(true);
	second();
	expect(getIsDialogOpen()).toBe(false);
});
