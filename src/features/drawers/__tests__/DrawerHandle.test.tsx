/**
 * The icon of a drawer handle has the active color while the panel's selector says so.
 */

/**
 * External dependencies
 */
import React from 'react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

/**
 * Internal dependencies
 */
import DrawerHandle from '../components/DrawerHandle';
import DrawerContext from '../DrawerContext';
import { featureRegistry } from '../../FeatureRegistry';

jest.mock('../../../components/generic/primitives/ContrastIcon', () => 'ContrastIcon');
// The app's hooks import every feature.
jest.mock('../../../store/hooks', () => ({
	useAppSelector: require('react-redux').useSelector,
}));
jest.mock('react-native-gesture-handler', () => ({
	GestureDetector: ({ children }: { children: unknown }) => children,
}));
jest.mock('react-native-paper', () => ({
	Button: 'Button',
	Icon: 'Icon',
	useTheme: () => ({
		dark: false,
		colors: { background: 'white', onBackground: 'black', active: 'blue' },
	}),
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const store = configureStore({
	reducer: {
		isGoingOn: (state: boolean = false, action: { type: string }) =>
			'start' === action.type ? true : state,
	},
});

(featureRegistry.getDrawerPanels as jest.Mock).mockReturnValue({
	withSelector: { selectIsActive: (state: { isGoingOn: boolean }) => state.isGoingOn },
	withoutSelector: {},
});

let renderer: ReactTestRenderer;

const render = (itemKey: string, selectedItemKey?: string) =>
	act(() => {
		renderer = create(
			<Provider store={store}>
				<DrawerContext.Provider value={{ side: 'left', selectedItemKey } as any}>
					<DrawerHandle
						itemKey={itemKey}
						gesture={{} as any}
					/>
				</DrawerContext.Provider>
			</Provider>
		);
	});

const iconColor = () => renderer.root.findByType('ContrastIcon' as any).props.color;

afterEach(() => act(() => renderer.unmount()));

describe('DrawerHandle', () => {
	it('has the active color only while the selector is true', async () => {
		await render('withSelector');
		expect(iconColor()).toBe('black');

		await act(async () => {
			store.dispatch({ type: 'start' });
		});
		expect(iconColor()).toBe('blue');
	});

	it('has the active color on a selected handle too', async () => {
		await render('withSelector', 'withSelector');
		expect(iconColor()).toBe('blue');
	});

	it('keeps the normal color without a selector', async () => {
		await render('withoutSelector');
		expect(iconColor()).toBe('black');
	});
});
