/**
 * The busy indicator `routing:calc` while BRouter calculates.
 */

/**
 * External dependencies
 */
import { configureStore } from '@reduxjs/toolkit';

/**
 * Internal dependencies
 */
import '../connectStorage';
import routingReducer, {
	deleteSegments,
	onSetDbPath,
	setIsRoutingAction,
	setSegment,
} from '../slice';
import uiReducer from '../../ui/slice';
import { listenerMiddleware } from '../../../store/listenerMiddleware';

jest.mock('../../dbLoader/DBConnection', () => ({ dbConnection: {} }));

const createStore = () =>
	configureStore({
		reducer: {
			routing: routingReducer,
			ui: uiReducer,
			dbLoader: (state = { initialized: false }) => state,
		},
		middleware: (getDefault) =>
			getDefault({ serializableCheck: false, immutableCheck: false }).prepend(
				listenerMiddleware.middleware
			),
	});

const fetching = { fromId: 1, toId: 2, isFetching: true };

const busy = (store: ReturnType<typeof createStore>) =>
	store.getState().ui.busyKeys.includes('routing:calc');

const start = () => {
	const store = createStore();
	const dispatch = store.dispatch as (action: any) => unknown;
	dispatch(setIsRoutingAction(7));
	dispatch(setSegment(fetching));
	expect(busy(store)).toBe(true);
	return { store, dispatch };
};

describe('routing:calc busy key', () => {
	it('goes off when the segment is done', () => {
		const { store, dispatch } = start();
		dispatch(setSegment({ ...fetching, isFetching: false, positions: [] }));
		expect(busy(store)).toBe(false);
	});

	it('goes off when the segment failed', () => {
		const { store, dispatch } = start();
		dispatch(setSegment({ ...fetching, isFetching: false, errorMsg: 'error' }));
		expect(busy(store)).toBe(false);
	});

	it('goes off when routing stops', () => {
		const { store, dispatch } = start();
		dispatch(setIsRoutingAction(false));
		expect(busy(store)).toBe(false);
	});

	it('goes off when the segment is removed', () => {
		const { store, dispatch } = start();
		dispatch(deleteSegments(['1_2']));
		expect(busy(store)).toBe(false);
	});

	it('goes off when the database changes', () => {
		const { store, dispatch } = start();
		dispatch(onSetDbPath());
		expect(busy(store)).toBe(false);
	});

	it('is on for a route which starts while the old one is calculating', () => {
		const { store, dispatch } = start();
		dispatch(setIsRoutingAction(8));
		expect(busy(store)).toBe(false);
		// The old calculation isn't published any more, see processRouting.
		dispatch(setSegment({ fromId: 3, toId: 4, isFetching: true }));
		expect(busy(store)).toBe(true);
	});
});
