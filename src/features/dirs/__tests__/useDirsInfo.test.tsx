/**
 * Reading folders: once, and again on request.
 */

/**
 * External dependencies
 */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';

/**
 * Internal dependencies
 */
import dirsReducer, { removeDirInfoCacheEntry } from '../slice';
import useDirsInfo from '../hooks/useDirsInfo';
import { getDirInfoCacheId } from '../utils';
import { FsModule } from '../../../nativeModules';

jest.mock('../../../nativeModules', () => ({ FsModule: { getInfo: jest.fn() } }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const getInfo = FsModule.getInfo as jest.Mock;
const navDirs: `/${string}`[] = ['/maps'];
const extensions = ['map'];

const filesNamed = (...names: string[]) => ({
	navChildren: names.map((name) => ({ name, isDir: false, isFile: true })),
});

let result: ReturnType<typeof useDirsInfo>;
let renderer: ReturnType<typeof create> | undefined;

const Harness = () => {
	result = useDirsInfo({ navDirs, extensions, recursive: true });
	return null;
};

const render = async () => {
	const store = configureStore({ reducer: { dirs: dirsReducer } });
	await act(async () => {
		renderer = create(
			<Provider store={store}>
				<Harness />
			</Provider>
		);
	});
	return store;
};

const names = () => result.dirsInfo?.['/maps']?.navChildren?.map(({ name }) => name);

beforeEach(() => {
	getInfo.mockReset();
});

afterEach(() => {
	act(() => renderer?.unmount());
});

describe('useDirsInfo', () => {
	it('reads the folder once', async () => {
		getInfo.mockResolvedValue(filesNamed('/maps/a.map'));
		await render();

		expect(names()).toEqual(['/maps/a.map']);
		expect(getInfo).toHaveBeenCalledTimes(1);
	});

	it('lists a new file after refresh', async () => {
		getInfo.mockResolvedValueOnce(filesNamed('/maps/a.map'));
		getInfo.mockResolvedValueOnce(filesNamed('/maps/a.map', '/maps/b.map'));
		await render();

		await act(async () => result.refresh());

		expect(names()).toEqual(['/maps/a.map', '/maps/b.map']);
	});

	it('keeps the old list while it reads again', async () => {
		getInfo.mockResolvedValueOnce(filesNamed('/maps/a.map'));
		getInfo.mockReturnValueOnce(new Promise(() => {}));
		await render();

		await act(async () => result.refresh());

		expect(result.isLoading).toBe(false);
		expect(names()).toEqual(['/maps/a.map']);
	});

	it('reads again when its entry is removed', async () => {
		getInfo.mockResolvedValueOnce(filesNamed('/maps/a.map'));
		getInfo.mockResolvedValueOnce(filesNamed('/maps/b.map'));
		const store = await render();

		await act(async () => {
			store.dispatch(
				removeDirInfoCacheEntry(getDirInfoCacheId({ navDirs, extensions, recursive: true }))
			);
		});

		expect(names()).toEqual(['/maps/b.map']);
	});
});
