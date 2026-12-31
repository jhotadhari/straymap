/**
 * External dependencies
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { isEqual } from 'lodash-es';

/**
 * Internal dependencies
 */
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { selectMapsforgeGeneral } from '../selectors';
import { setMapsforgeGeneral } from '../slice';
import type { MapsforgeGeneral } from '../types';

/**
 * Local copy of the general mapsforge settings for a dialog, saved when it is
 * closed. Every change of the store destroys and creates the map, so that must
 * not happen with each key that is typed.
 */
const useMapsforgeGeneralDraft = () => {
	const dispatch = useAppDispatch();

	const settings = useAppSelector(selectMapsforgeGeneral);
	const settingsRef = useRef(settings);
	settingsRef.current = settings;

	const [draft, setDraft] = useState(settings);
	const draftRef = useRef(draft);
	draftRef.current = draft;

	// Changed by another control, or restored from the storage
	useEffect(() => setDraft(settings), [settings]);

	const updateDraft = useCallback(
		(partial: Partial<MapsforgeGeneral>) => setDraft((prev) => ({ ...prev, ...partial })),
		[]
	);

	// Stable, because ListItemModalControl calls it again when it changes.
	const saveDraft = useCallback(() => {
		if (!isEqual(draftRef.current, settingsRef.current)) {
			dispatch(setMapsforgeGeneral(draftRef.current));
		}
	}, [dispatch]);

	return { draft, updateDraft, saveDraft };
};

export default useMapsforgeGeneralDraft;
