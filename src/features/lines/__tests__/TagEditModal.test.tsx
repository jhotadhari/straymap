/**
 * "List routes" in the tag modal needs the number of routes of the tag.
 */

/**
 * External dependencies
 */
import React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * Internal dependencies
 */
import TagEditModal from '../components/TagEditModal/TagEditModal';
import RowShowRoutes from '../components/TagEditModal/RowShowRoutes';
import { fetchTagsWithLineCounts } from '../db/fetch';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let mockTagTemp: { id: number } | null = null;
jest.mock('../../../store/hooks', () => ({
	useAppDispatch: () => jest.fn(),
	useAppSelector: () => mockTagTemp,
}));
jest.mock('../db/fetch', () => ({ fetchTagsWithLineCounts: jest.fn() }));
jest.mock('../db/actionsTag', () => ({ updateTag: jest.fn() }));
jest.mock('../../../components/generic/wrapper/ModalWrapper', () => 'ModalWrapper');
jest.mock('../../../components/generic/infoWrapper/InfoLabelRow', () => 'InfoLabelRow');
jest.mock('../../../components/generic/primitives/ButtonHighlight', () => 'ButtonHighlight');
jest.mock('../../../compose/useButtonProps', () => ({
	useButtonProps: ({ disabled }: { disabled: boolean }) => ({ disabled }),
}));
jest.mock('../components/TagEditModal/RowLabel', () => () => null);
jest.mock('../components/TagEditModal/RowColor', () => () => null);
jest.mock('../components/TagEditModal/RowNotes', () => () => null);
jest.mock('../components/TagEditModal/RowDelete', () => () => null);

const queryClient = new QueryClient({
	defaultOptions: { queries: { staleTime: Infinity, gcTime: 0 } },
});
const element = () => (
	<QueryClientProvider client={queryClient}>
		<TagEditModal />
	</QueryClientProvider>
);

let renderer: ReactTestRenderer;
const open = async (id: number | null) => {
	mockTagTemp = id ? { id } : null;
	await act(async () => {
		renderer ? renderer.update(element()) : (renderer = create(element()));
	});
	// React Query notifies its observers in a timeout.
	await act(async () => new Promise<void>((resolve) => setTimeout(resolve, 10)));
};
const isDisabled = () =>
	renderer.root.findByType(RowShowRoutes).findByType('ButtonHighlight' as any).props.disabled;

const tags = (count: number) => [
	{ id: 1, label: 'with', line_count: count },
	{ id: 2, label: 'without', line_count: 0 },
];

describe('TagEditModal, list routes', () => {
	it('is enabled for a tag with routes only, with a fresh count on each opening', async () => {
		(fetchTagsWithLineCounts as jest.Mock).mockResolvedValue(tags(3));
		await open(1);
		expect(isDisabled()).toBe(false);

		await open(null);
		await open(2);
		expect(isDisabled()).toBe(true);

		// The tag lost its routes meanwhile.
		await open(null);
		(fetchTagsWithLineCounts as jest.Mock).mockResolvedValue(tags(0));
		await open(1);
		expect(isDisabled()).toBe(true);
	});
});
