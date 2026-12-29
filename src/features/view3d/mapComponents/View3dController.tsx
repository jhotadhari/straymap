/**
 * External dependencies
 */
import { FC, useContext, useEffect, useRef } from 'react';
import { useMap } from 'react-native-mapsforge-vtm';
import { useTranslation } from 'react-i18next';

/**
 * Internal dependencies
 */
import { AppContext } from '../../../Context';
import { ErrorToastContext } from '../../../components/ErrorToast/Context';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { selectHgtDirPath } from '../../baseMap/selectors';
import { confirmStart, START_OK_MS } from '../connectStorage';
import { SWITCH_DURATION_MS, TILT_3D } from '../constants';
import useNorthUpFromAbove from '../hooks/useNorthUpFromAbove';
import { selectIsActive, selectIsTerrainShown, selectNorthUpFromAbove } from '../selectors';
import { hideTerrain } from '../slice';

/**
 * Moves the map when 3D mode is switched on or off. The terrain itself is a
 * prop of the MapContainer, see AppView.
 */
const View3dController: FC = () => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();
	const { showError } = useContext(ErrorToastContext);
	const { mapViewNativeNodeHandle } = useContext(AppContext);
	const { easeTo } = useMap(mapViewNativeNodeHandle);

	const isActive = useAppSelector(selectIsActive);
	const isTerrainShown = useAppSelector(selectIsTerrainShown);
	const northUpFromAbove = useAppSelector(selectNorthUpFromAbove);
	const hgtDirPath = useAppSelector(selectHgtDirPath);

	// Not when the map is created: then it already starts with its tilt.
	const lastActiveRef = useRef(isActive);
	useEffect(() => {
		if (lastActiveRef.current === isActive) {
			return;
		}
		lastActiveRef.current = isActive;
		const target = isActive ? { tilt: TILT_3D } : { tilt: 0, bearing: 0 };
		easeTo(target, { duration: SWITCH_DURATION_MS }).catch(() => {});
		if (isActive) {
			if (!hgtDirPath) {
				showError(t('view3d.noDem', { dem: t('dem'), general: t('ui.items.general') }));
			}
		}
	}, [
		isActive,
		hgtDirPath,
		easeTo,
		showError,
		t,
	]);

	// By time, not when the movement ends: a touch stops it, and the terrain
	// must go in any case.
	useEffect(() => {
		if (isActive || !isTerrainShown) {
			return;
		}
		const timeout = setTimeout(() => dispatch(hideTerrain()), SWITCH_DURATION_MS + 100);
		return () => clearTimeout(timeout);
	}, [
		isActive,
		isTerrainShown,
		dispatch,
	]);

	// Also when switched off in the meantime: then the app survived, too.
	useEffect(() => {
		const timeout = setTimeout(confirmStart, START_OK_MS);
		return () => clearTimeout(timeout);
	}, []);

	useNorthUpFromAbove(northUpFromAbove);

	return null;
};

export default View3dController;
