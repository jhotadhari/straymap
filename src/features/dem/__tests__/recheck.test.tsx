/**
 * A file that is in the folder when a download starts is never replaced.
 */

/**
 * External dependencies
 */
import React from 'react';
import { act, create } from 'react-test-renderer';

/**
 * Internal dependencies
 */
import DemQueue from '../components/DemQueue';
import { recheckTiles } from '../recheck';
import { holdTileFiles, readTileFiles } from '../tileFiles';
import { getTileJob } from '../downloads/catalog';
import { FsModule } from '../../../nativeModules';
import type { DownloadRequest } from '../../downloads/hooks/useStartDownload';

const mockDispatch = jest.fn();

jest.mock('../../../nativeModules', () => ({ FsModule: { listFileSizes: jest.fn() } }));
jest.mock('react-native-paper', () => ({ Text: 'Text' }));
jest.mock('../../../store/hooks', () => ({ useAppDispatch: () => mockDispatch }));
jest.mock('../../downloads/thunks', () => ({
	dropDownloads: (ids: string[]) => ({ ids }),
	getActiveIds: () => 'activeIds',
}));
jest.mock('../../../components/generic/primitives/ButtonHighlight', () => 'ButtonHighlight');
jest.mock('../../../compose/useButtonProps', () => ({ useButtonProps: () => ({}) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const listFileSizes = FsModule.listFileSizes as jest.Mock;
const list = (...paths: string[]) => ({ paths, sizes: paths.map(() => 1) });

const VOLUME = '/media';
const jobs = ['N47E011', 'N47E012'].map((tile) => getTileJob({ tile, size: 10 }));

beforeEach(() => {
	mockDispatch.mockReset();
	listFileSizes.mockReset();
});

describe('recheckTiles', () => {
	it('keeps only what is still missing', async () => {
		listFileSizes.mockResolvedValue(list('/media/dem/sub/n47e011.hgt'));

		await expect(recheckTiles(jobs, VOLUME)).resolves.toEqual({
			missing: [jobs[1]],
			present: [jobs[0]],
		});
		expect(listFileSizes).toHaveBeenCalledWith('/media/dem', expect.any(Array));
	});

	it('does not use what was read before', async () => {
		listFileSizes.mockResolvedValueOnce(list());
		listFileSizes.mockResolvedValue(list('/media/dem/N47E011.hgt'));
		const release = holdTileFiles();
		await readTileFiles(['/media/dem'], 0);

		const { missing } = await recheckTiles(jobs, VOLUME);

		expect(missing).toEqual([jobs[1]]);
		// And what was read before is forgotten.
		await expect(readTileFiles(['/media/dem'], 0)).resolves.toHaveLength(1);
		release();
	});
});

describe('tiles that are queued or running at the start', () => {
	it('are not queued again, also when the listing misses them', async () => {
		// It finishes while the folder is read.
		listFileSizes.mockResolvedValue(list());

		const { missing } = await recheckTiles(jobs, VOLUME, new Set([jobs[0]!.id]));

		expect(missing).toEqual([jobs[1]]);
	});
});

describe('continuing elevation tiles', () => {
	it('leaves out and drops what was put there meanwhile', async () => {
		listFileSizes.mockResolvedValue(list('/media/dem/N47E011.hgt'));
		mockDispatch.mockImplementation((action) => (action === 'activeIds' ? new Set() : action));
		const startRequest = jest.fn();
		let renderer!: ReturnType<typeof create>;
		act(() => {
			renderer = create(
				<DemQueue
					items={jobs.map((job) => ({ job, volume: VOLUME, status: 'interrupted' }))}
					startRequest={startRequest}
				/>
			);
		});
		act(() => renderer.root.findAllByType('ButtonHighlight' as never)[0]!.props.onPress());
		const request: DownloadRequest = startRequest.mock.calls[0][0];

		await expect(request.recheck!(VOLUME)).resolves.toEqual([jobs[1]]);
		expect(mockDispatch).toHaveBeenCalledWith({ ids: [jobs[0]!.id] });
		act(() => renderer.unmount());
	});
});
