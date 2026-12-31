/**
 * When elevation files arrived: sets the folder if none is set, and lets the
 * map read it again.
 */

/**
 * External dependencies
 */
import { FC, useEffect } from 'react';

/**
 * Internal dependencies
 */
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { selectHgtDirPath } from '../../baseMap/selectors';
import { setHgtDirPath } from '../../baseMap/slice';
import { selectCompleted, selectInstalled, selectItems } from '../../downloads/selectors';
import { forgetInstalled } from '../../downloads/slice';
import { reloadDem } from '../slice';

const DemDownloadsDone: FC = () => {
	const dispatch = useAppDispatch();
	const completed = useAppSelector(selectCompleted);
	const installed = useAppSelector(selectInstalled);
	const items = useAppSelector(selectItems);
	const hgtDirPath = useAppSelector(selectHgtDirPath);

	// Once for all tiles, not after each of them.
	const isBusy = items.some(
		({ job, status }) =>
			job.category === 'dem' && status !== 'interrupted' && status !== 'failed'
	);

	useEffect(() => {
		const done = completed.filter((id) => installed[id]?.job.category === 'dem');
		if (isBusy || !done.length) {
			return;
		}
		const path = installed[done[0]!]!.paths[0];
		if (!hgtDirPath && path) {
			dispatch(setHgtDirPath(path.slice(0, path.lastIndexOf('/')) as `/${string}`));
		}
		// The files themselves say what is there.
		dispatch(forgetInstalled(done));
		dispatch(reloadDem());
	}, [
		isBusy,
		completed,
		installed,
		hgtDirPath,
		dispatch,
	]);

	return null;
};

export default DemDownloadsDone;
