/**
 * External dependencies
 */
import { useEffect, useMemo, useState } from 'react';

/**
 * Internal dependencies
 */
import { useAppSelector } from '../../store/hooks';
import { logError } from '../../lib/utils';
import { selectHgtDirPath } from '../baseMap/selectors';
import { selectAppDirs } from '../dirs/selectors';
import { summarizeTiles } from './downloads/tiles';
import { holdTileFiles, readTileFiles } from './tileFiles';

/** The tiles in the elevation folders of the app and in the chosen one. */
const useInstalledTiles = () => {
	const appDirs = useAppSelector(selectAppDirs);
	const hgtDirPath = useAppSelector(selectHgtDirPath);
	const revision = useAppSelector((state) => state.dem.revision);
	const [summary, setSummary] = useState({ count: 0, bytes: 0 });

	const navDirs = useMemo(() => {
		const dirs: string[] = appDirs.dem ?? [];
		return hgtDirPath?.startsWith('/') && !dirs.includes(hgtDirPath)
			? [...dirs, hgtDirPath]
			: dirs;
	}, [appDirs.dem, hgtDirPath]);

	useEffect(() => holdTileFiles(), []);

	useEffect(() => {
		let isCurrent = true;
		readTileFiles(navDirs, revision)
			.then((files) => isCurrent && setSummary(summarizeTiles(files)))
			.catch((err) => logError('useInstalledTiles', err));
		return () => {
			isCurrent = false;
		};
	}, [navDirs, revision]);

	return summary;
};

export default useInstalledTiles;
