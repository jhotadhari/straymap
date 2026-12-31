/**
 * The check right before a download starts.
 */

/**
 * External dependencies
 */
import React from 'react';
import { act, create } from 'react-test-renderer';

/**
 * Internal dependencies
 */
import useStartDownload, { DownloadRequest } from '../hooks/useStartDownload';
import { planDownload } from '../plan';
import type { DownloadJob } from '../types';

const mockDispatch = jest.fn();

jest.mock('react-native-paper', () => ({ Text: 'Text' }));
jest.mock('../../../store/hooks', () => ({
	useAppDispatch: () => mockDispatch,
	useAppSelector: () => ({}),
}));
jest.mock('../../dirs/selectors', () => ({}));
jest.mock('../../onlineAccess/selectors', () => ({}));
jest.mock('../selectors', () => ({}));
jest.mock('../slice', () => ({}));
jest.mock('../thunks', () => ({ startDownloads: (jobs: unknown) => ({ jobs }) }));
jest.mock('../plan', () => ({ planDownload: jest.fn() }));
jest.mock('../../../components/generic/wrapper/ModalWrapper', () => 'ModalWrapper');
jest.mock('../../../components/generic/primitives/ButtonHighlight', () => 'ButtonHighlight');
jest.mock('../../../compose/useButtonProps', () => ({ useButtonProps: () => ({}) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const job = (id: string) => ({ id }) as DownloadJob;
const request = (recheck?: DownloadRequest['recheck']): DownloadRequest => ({
	jobs: [job('a'), job('b')],
	title: 'x',
	size: 1,
	neededBytes: 1,
	recheck,
});

let hook: ReturnType<typeof useStartDownload>;
const Harness = () => {
	hook = useStartDownload();
	return <>{hook.dialog}</>;
};

const render = () => {
	let renderer!: ReturnType<typeof create>;
	act(() => {
		renderer = create(<Harness />);
	});
	return renderer;
};

beforeEach(() => {
	mockDispatch.mockReset();
	(planDownload as jest.Mock).mockReset();
	(planDownload as jest.Mock).mockResolvedValue({ type: 'start', volume: '/media' });
});

describe('useStartDownload', () => {
	it('queues what the check leaves, and starts only once while it runs', async () => {
		let finish!: (jobs: DownloadJob[]) => void;
		const recheck = jest.fn(() => new Promise<DownloadJob[]>((resolve) => (finish = resolve)));
		render();

		await act(async () => {
			hook.startRequest(request(recheck));
			hook.startRequest(request(recheck));
		});
		expect(hook.isStarting).toBe(true);
		await act(async () => finish([job('b')]));

		expect(recheck).toHaveBeenCalledTimes(1);
		expect(recheck).toHaveBeenCalledWith('/media');
		expect(mockDispatch.mock.calls).toEqual([[{ jobs: [job('b')] }]]);
		expect(hook.isStarting).toBe(false);
	});

	it('starts only once also from another page or dialog', async () => {
		let finish!: (jobs: DownloadJob[]) => void;
		const recheck = jest.fn(() => new Promise<DownloadJob[]>((resolve) => (finish = resolve)));
		const first = render();
		await act(async () => hook.startRequest(request(recheck)));
		// Closed, and another one opened while the folder is read.
		act(() => first.unmount());
		render();

		expect(hook.isStarting).toBe(true);
		await act(async () => hook.startRequest(request(recheck)));
		await act(async () => finish([]));

		expect(recheck).toHaveBeenCalledTimes(1);
		expect(hook.isStarting).toBe(false);
	});

	it('checks after the question was answered, not before', async () => {
		(planDownload as jest.Mock).mockResolvedValue({
			type: 'confirm',
			volume: '/media',
			warnings: { isMetered: true, isSpaceShort: false },
			freeBytes: 1,
		});
		const recheck = jest.fn().mockResolvedValue([]);
		const renderer = render();

		await act(async () => hook.startRequest(request(recheck)));
		expect(recheck).not.toHaveBeenCalled();
		await act(async () => renderer.root.findByType('ButtonHighlight' as never).props.onPress());

		expect(recheck).toHaveBeenCalledTimes(1);
		expect(mockDispatch).not.toHaveBeenCalled();
	});
});
