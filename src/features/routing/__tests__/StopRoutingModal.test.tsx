/**
 * The X of the route planning panel and the modal it opens. What the choices
 * do is tested in stopRouting.test.ts.
 */

/**
 * External dependencies
 */
import React from 'react';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Provider } from 'react-redux';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

/**
 * Internal dependencies
 */
import DisplayComponent from '../drawerPanels/routing/DisplayComponent';
import routingReducer, { setIsRoutingAction } from '../slice';
import DrawerContext from '../../drawers/DrawerContext';
import { fetchRoutes } from '../db/fetch';
import { stopRouting } from '../stopRouting';

jest.mock('../db/fetch', () => ({ fetchRoutes: jest.fn() }));
jest.mock('../stopRouting', () => ({
	stopRouting: jest.fn((choice: string) => ({ type: 'test/stopRouting', payload: choice })),
}));
jest.mock('../components/DrawerTopBar/DrawerTopBar', () => 'DrawerTopBar');
jest.mock('../components/PointsList', () => 'PointsList');
jest.mock('../components/BrouterUnavailableNotice', () => 'Notice');
jest.mock('../../drawers/components/DrawerPanelHeading', () => 'Heading');
jest.mock('../../../components/generic/primitives/ButtonHighlight', () => 'Button');
jest.mock('../../../components/generic/wrapper/ModalWrapper', () => 'Modal');

// The app's hooks import every feature.
jest.mock('../../../store/hooks', () => {
	const redux = require('react-redux');
	return { useAppSelector: redux.useSelector, useAppDispatch: redux.useDispatch };
});
// The shared mock has no Text.
jest.mock('react-native-paper', () => ({
	Text: 'Text',
	useTheme: () => ({ dark: false, colors: {} }),
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const fetchRoutesMock = fetchRoutes as jest.Mock;
const stopRoutingMock = stopRouting as unknown as jest.Mock;
const expand = jest.fn();

const routeWithPoints = (count: number) => [
	{ id: 7, line_id: 3, points: Array.from({ length: count }, (_, i) => ({ id: i })) },
];

let renderer: ReactTestRenderer;
let queryClient: QueryClient;

const render = async () => {
	const store = configureStore({ reducer: { routing: routingReducer } });
	store.dispatch(setIsRoutingAction(7));
	// Without this, the cache timers keep Jest running.
	queryClient = new QueryClient({ defaultOptions: { mutations: { gcTime: Infinity } } });
	await act(async () => {
		renderer = create(
			<Provider store={store}>
				<QueryClientProvider client={queryClient}>
					<DrawerContext.Provider value={{ height: 300, expand } as any}>
						<DisplayComponent />
					</DrawerContext.Provider>
				</QueryClientProvider>
			</Provider>
		);
	});
	return store;
};

const flush = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 10)));

const pressClose = async () => {
	await act(async () => {
		renderer.root.findByType('Heading' as any).props.onActionPress();
	});
	await flush();
};

const modals = () => renderer.root.findAllByType('Modal' as any);

const button = (label: string) =>
	renderer.root.findAllByType('Button' as any).find((node) => node.props.children === label)!;

const press = async (label: string) => {
	await act(async () => {
		button(label).props.onPress();
	});
	await flush();
};

beforeEach(() => {
	jest.clearAllMocks();
	fetchRoutesMock.mockResolvedValue(routeWithPoints(2));
});

afterEach(async () => {
	await act(async () => renderer.unmount());
	queryClient.clear();
});

describe('stopping route planning', () => {
	it('asks first', async () => {
		await render();
		expect(modals()).toHaveLength(0);

		await pressClose();

		expect(modals()).toHaveLength(1);
		expect(modals()[0].props.headerLabel).toBe('routing.stopRouting');
		expect(stopRoutingMock).not.toHaveBeenCalled();
		expect(expand).not.toHaveBeenCalled();
	});

	it.each([
		['routing.stopRoutingKeep', 'keep'],
		['routing.stopRoutingRemoveFromMap', 'removeFromMap'],
		['routing.stopRoutingDelete', 'delete'],
	])('%s stops with the choice "%s"', async (label, choice) => {
		await render();
		await pressClose();

		await press(label);

		expect(stopRoutingMock.mock.calls).toEqual([[choice, 7]]);
		expect(expand).toHaveBeenCalledWith(false);
		expect(modals()).toHaveLength(0);
	});

	it('continues routing when the modal is closed', async () => {
		const store = await render();
		await pressClose();

		await act(async () => modals()[0].props.onDismiss());

		expect(modals()).toHaveLength(0);
		expect(stopRoutingMock).not.toHaveBeenCalled();
		expect(expand).not.toHaveBeenCalled();
		expect(store.getState().routing.isRouting).toBe(7);
	});

	it.each([0, 1])('deletes without asking with %i waypoints', async (count) => {
		fetchRoutesMock.mockResolvedValue(routeWithPoints(count));
		await render();

		await pressClose();

		expect(modals()).toHaveLength(0);
		expect(stopRoutingMock.mock.calls).toEqual([['delete', 7]]);
		expect(expand).toHaveBeenCalledWith(false);
	});

	it('closes the modal when another route gets active', async () => {
		const store = await render();
		await pressClose();

		await act(async () => {
			store.dispatch(setIsRoutingAction(8));
		});

		expect(modals()).toHaveLength(0);
	});
});
