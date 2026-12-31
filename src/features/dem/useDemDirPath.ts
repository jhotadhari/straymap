/**
 * External dependencies
 */
import { useEffect, useState } from 'react';

/**
 * Internal dependencies
 */
import { useAppSelector } from '../../store/hooks';

/**
 * The folder, but not for one render after elevation files were added: the map
 * reads a folder only once, so it has to be given again.
 */
const useDemDirPath = <T>(path: T): T | undefined => {
	const revision = useAppSelector((state) => state.dem.revision);
	const [applied, setApplied] = useState(revision);
	useEffect(() => setApplied(revision), [revision]);
	return applied === revision ? path : undefined;
};

export default useDemDirPath;
