/**
 * The bulk action "Remove from map" and the active route.
 */

/**
 * External dependencies
 */
import React from 'react';
import { act, create } from 'react-test-renderer';

/**
 * Internal dependencies
 */
import useRemoveFromMap from '../components/LinesTable/useBulkActions/useRemoveFromMap';
import { FooterContext } from '../components/LinesTable/Context';
import { setIsRouting } from '../../routing/slice';

const mockDispatch = jest.fn();
jest.mock('../../../store/hooks', () => ({ useAppDispatch: () => mockDispatch }));
jest.mock('../../routing/slice', () => ({
	setIsRouting: jest.fn((value) => ({ type: 'test/setIsRouting', payload: value })),
}));

const removeFromMap = async (checkedIds: number[]) => {
	let action: ReturnType<typeof useRemoveFromMap>;
	const Probe = () => {
		action = useRemoveFromMap();
		return null;
	};
	await act(async () => {
		create(
			<FooterContext.Provider
				value={{ checkedIds, lineIds: [], linesCount: 0, routingLineId: 3 }}
			>
				<Probe />
			</FooterContext.Provider>
		);
	});
	await act(async () => action!.cb());
};

beforeEach(() => jest.clearAllMocks());

describe('useRemoveFromMap', () => {
	it('stops routing when the line of the active route is ticked', async () => {
		await removeFromMap([1, 3]);
		expect(setIsRouting).toHaveBeenCalledWith(false);
	});

	it('keeps routing otherwise', async () => {
		await removeFromMap([1, 2]);
		expect(setIsRouting).not.toHaveBeenCalled();
	});
});
