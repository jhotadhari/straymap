/**
 * The selection the routes browser keeps until it writes it to Redux.
 */

/**
 * External dependencies
 */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';

/**
 * Internal dependencies
 */
import useSelectionBuffer from '../components/LinesTable/useSelectionBuffer';
import linesReducer, { setLineSelected, setLinesSelected } from '../slice';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const setup = async (selected: number[]) => {
	const store = configureStore({ reducer: { lines: linesReducer } });
	const run = (thunk: unknown) => store.dispatch(thunk as any);
	run(setLinesSelected(selected));

	let buffer: ReturnType<typeof useSelectionBuffer>;
	const Probe = () => {
		buffer = useSelectionBuffer();
		return null;
	};
	let renderer: ReturnType<typeof create>;
	await act(async () => {
		renderer = create(
			<Provider store={store}>
				<Probe />
			</Provider>
		);
	});

	return {
		run,
		redux: () => [...store.getState().lines.selected].sort(),
		shown: () => [...buffer![0]].sort(),
		set: (ids: number[]) => act(async () => buffer![1](ids)),
		flush: () => act(async () => buffer![2]()),
		unmount: () => act(async () => renderer!.unmount()),
		renderer: () => renderer!,
	};
};

describe('useSelectionBuffer', () => {
	it('writes to Redux on flush only', async () => {
		const table = await setup([1]);
		await table.set([1, 2]);
		expect(table.redux()).toEqual([1]);
		await table.flush();
		expect(table.redux()).toEqual([1, 2]);
	});

	it('writes to Redux on unmount', async () => {
		const table = await setup([1]);
		await table.set([2]);
		await table.unmount();
		expect(table.redux()).toEqual([2]);
	});

	it('shows changes made elsewhere and keeps its own', async () => {
		const table = await setup([1]);
		await table.set([1, 2]);
		await act(async () => {
			table.run(setLineSelected(1, false));
			table.run(setLineSelected(3, true));
		});
		expect(table.shown()).toEqual([2, 3]);
		await table.unmount();
		expect(table.redux()).toEqual([2, 3]);
	});

	it('keeps a change made in the same tick as the unmount', async () => {
		const table = await setup([1]);
		await act(async () => {
			table.run(setLineSelected(3, true));
			table.renderer().unmount();
		});
		expect(table.redux()).toEqual([1, 3]);
	});
});
