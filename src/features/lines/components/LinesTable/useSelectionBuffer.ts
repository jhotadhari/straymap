/**
 * External dependencies
 */
import { Dispatch, SetStateAction, useCallback, useEffect, useRef, useState } from 'react';
import { difference, uniq, without } from 'lodash-es';

/**
 * Internal dependencies
 */
import type { AppThunk } from '../../../../store/store';
import { useAppDispatch, useAppSelector } from '../../../../store/hooks';
import { selectSelected } from '../../selectors';
import { setLinesSelected } from '../../slice';

/** `ids` is what the table shows, `base` the selection in Redux it builds on. */
interface Buffer {
	base: number[];
	ids: number[];
}

/** The selection in Redux plus what was changed in the buffer. */
const merge = (selected: number[], { base, ids }: Buffer): number[] =>
	without(uniq([...selected, ...difference(ids, base)]), ...difference(base, ids));

/**
 * The lines on the map as the table shows them. Toggles stay local, so not
 * every tap updates Redux, until `flush` or the unmount. Changes of the
 * selection in Redux from elsewhere show up in the buffer, and writing the
 * buffer doesn't undo them.
 */
const useSelectionBuffer = () => {
	const dispatch = useAppDispatch();
	const selected = useAppSelector(selectSelected);

	const [buffer, setBuffer] = useState<Buffer>({ base: selected, ids: selected });

	// Adjusted during rendering, so `base` and `ids` always match.
	if (buffer.base !== selected) {
		setBuffer((prev) => ({ base: selected, ids: merge(selected, prev) }));
	}

	const setIds: Dispatch<SetStateAction<number[]>> = useCallback((action) => {
		setBuffer((prev) => ({
			...prev,
			ids: typeof action === 'function' ? action(prev.ids) : action,
		}));
	}, []);

	const bufferRef = useRef(buffer);
	useEffect(() => {
		bufferRef.current = buffer;
	}, [buffer]);

	const flush = useCallback(() => {
		const thunk: AppThunk = (thunkDispatch, getState) => {
			// Read from the store: at unmount, Redux may have changed
			// without the table having rendered again.
			thunkDispatch(setLinesSelected(merge(selectSelected(getState()), bufferRef.current)));
		};
		dispatch(thunk);
	}, [dispatch]);

	useEffect(() => flush, [flush]);

	return [
		buffer.ids,
		setIds,
		flush,
	] as const;
};

export default useSelectionBuffer;
