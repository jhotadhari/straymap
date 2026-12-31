/**
 * External dependencies
 */
import { useEffect, useMemo } from 'react';

/**
 * Internal dependencies
 */
import { useAppSelector } from '../../store/hooks';
import { selectHgtDirPath } from '../baseMap/selectors';
import useDirsInfo from '../dirs/hooks/useDirsInfo';
import { selectAppDirs } from '../dirs/selectors';
import { summarizeTiles } from './downloads/tiles';

const EXTENSIONS = ['hgt', 'zip'];

/** The tiles in the elevation folders of the app and in the chosen one. */
const useInstalledTiles = () => {
	const appDirs = useAppSelector(selectAppDirs);
	const hgtDirPath = useAppSelector(selectHgtDirPath);

	const navDirs = useMemo(() => {
		const dirs = appDirs.dem ?? [];
		return hgtDirPath?.startsWith('/') && !dirs.includes(hgtDirPath as `/${string}`)
			? [...dirs, hgtDirPath as `/${string}`]
			: dirs;
	}, [appDirs.dem, hgtDirPath]);

	const { dirsInfo, refresh } = useDirsInfo({
		navDirs,
		extensions: EXTENSIONS,
		recursive: true,
	});
	useEffect(() => refresh(), [refresh]);

	return useMemo(
		() =>
			summarizeTiles(Object.values(dirsInfo ?? {}).flatMap((info) => info.navChildren ?? [])),
		[dirsInfo]
	);
};

export default useInstalledTiles;
