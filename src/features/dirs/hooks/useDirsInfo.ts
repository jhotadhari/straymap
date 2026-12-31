/**
 * External dependencies
 */
import { useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { sprintf } from 'sprintf-js';
import { useTranslation } from 'react-i18next';

/**
 * Internal dependencies
 */
import { FsModule } from '../../../nativeModules';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { AbsPath, DirInfo, DirInfoMap } from '../types';
import { getDirInfoCacheId } from '../utils';
import { addDirInfoCacheEntry } from '../slice';
import { selectDirsInfoCacheEntry } from '../selectors';
import { logError } from '../../../lib/utils';
import { ErrorToastContext } from '../../../components/ErrorToast/Context';

/**
 * The content of folders. It is read once and then kept in the store; call
 * `refresh` to read it again, for example when a picker is opened.
 */
const useDirsInfo = ({
	navDirs,
	extensions,
	recursive,
}: {
	navDirs: AbsPath[];
	extensions?: string[];
	recursive?: boolean;
}): { dirsInfo: DirInfoMap | undefined; isLoading: boolean; refresh: () => void } => {
	const dispatch = useAppDispatch();

	const { t } = useTranslation();

	const { showError } = useContext(ErrorToastContext);

	const dirInfoCacheId = useMemo(
		() =>
			getDirInfoCacheId({
				navDirs,
				extensions,
				recursive,
			}),
		[
			navDirs,
			extensions,
			recursive,
		]
	);

	const infos = useAppSelector((state) => selectDirsInfoCacheEntry(state, dirInfoCacheId));

	const refresh = useCallback(() => {
		Promise.all(
			navDirs.map((navDir) => {
				return new Promise((resolve: (value: DirInfoMap | false) => void) => {
					FsModule.getInfo(
						navDir,
						extensions && extensions.length ? extensions : null,
						!!recursive,
						null,
						null
					)
						.then(async (info: DirInfo) => {
							if (info) {
								resolve({ [navDir]: info });
							} else {
								resolve(false);
							}
						})
						.catch((err) => {
							logError('useDirsInfo.getInfo', err);
							showError(sprintf(t('errorGeneric'), err?.message ?? String(err)));
							resolve(false);
						});
				});
			})
		)
			.then((maps: (false | DirInfoMap)[]) => {
				let newInfos: DirInfoMap = {};
				maps.forEach((dirInfoMap: DirInfoMap | false) => {
					if (dirInfoMap) {
						newInfos = {
							...newInfos,
							...dirInfoMap,
						};
					}
				});
				dispatch(
					addDirInfoCacheEntry({
						id: dirInfoCacheId,
						entry: newInfos,
					})
				);
			})
			.catch((err) => {
				logError('useDirsInfo.addDirInfoCacheEntry', err);
				showError(sprintf(t('errorGeneric'), err?.message ?? String(err)));
			});
	}, [
		navDirs,
		extensions,
		recursive,
		dirInfoCacheId,
		showError,
		t,
		dispatch,
	]);

	// The effect has to run again when the entry is removed, but not merely
	// because the entry changed. Hence the flag, and the ref for the entry.
	const isMissing = undefined === infos;
	const isMissingRef = useRef(isMissing);
	isMissingRef.current = isMissing;

	useEffect(() => {
		if (isMissingRef.current) {
			refresh();
		}
	}, [refresh, isMissing]);

	return useMemo(
		() => ({
			dirsInfo: infos,
			isLoading: undefined === infos,
			refresh,
		}),
		[infos, refresh]
	);
};

export default useDirsInfo;
