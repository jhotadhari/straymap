/**
 * External dependencies
 */
import { FC, useContext, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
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
import { SWITCH_DURATION_MS } from '../constants';
import { selectIsActive, selectIsTerrainShown, selectRotateIn2d } from '../selectors';
import { hideTerrain } from '../slice';

/**
 * Moves the map back when 3D mode is switched off. The terrain itself is a
 * prop of the MapContainer, see AppView.
 */
const View3dController: FC = () => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();
	const { showError } = useContext(ErrorToastContext);
	const { mapViewNativeNodeHandle } = useContext(AppContext);
	const { easeTo, jumpTo } = useMap(mapViewNativeNodeHandle);

	const isActive = useAppSelector(selectIsActive);
	const isTerrainShown = useAppSelector(selectIsTerrainShown);
	const hgtDirPath = useAppSelector(selectHgtDirPath);

	// The view from above. The direction only stays where it can be changed.
	const rotateIn2d = useAppSelector(selectRotateIn2d);
	const viewFromAboveRef = useRef<{ tilt: number; bearing?: number }>({ tilt: 0 });
	viewFromAboveRef.current = rotateIn2d ? { tilt: 0 } : { tilt: 0, bearing: 0 };

	// Not when the map is created
	const lastActiveRef = useRef(isActive);
	useEffect(() => {
		if (lastActiveRef.current === isActive) {
			return;
		}
		lastActiveRef.current = isActive;
		if (!isActive) {
			easeTo(viewFromAboveRef.current, { duration: SWITCH_DURATION_MS }).catch(() => {});
		} else if (!hgtDirPath) {
			showError(t('view3d.noDem', { dem: t('dem'), general: t('ui.items.general') }));
		}
	}, [
		isActive,
		hgtDirPath,
		easeTo,
		showError,
		t,
	]);

	// By time, not when the movement ends: a touch or a new position in center
	// mode stops it. In 2D the map can't be tilted back, so it has to get there.
	useEffect(() => {
		if (isActive || !isTerrainShown) {
			return;
		}
		const timeout = setTimeout(() => {
			jumpTo(viewFromAboveRef.current).catch(() => {});
			dispatch(hideTerrain());
		}, SWITCH_DURATION_MS + 100);
		return () => clearTimeout(timeout);
	}, [
		isActive,
		isTerrainShown,
		jumpTo,
		dispatch,
	]);

	// Also when switched off or left in the meantime: then the app survived, too.
	useEffect(() => {
		const timeout = setTimeout(confirmStart, START_OK_MS);
		const subscription = AppState.addEventListener('change', (state) => {
			if (state === 'background') {
				confirmStart();
			}
		});
		return () => {
			clearTimeout(timeout);
			subscription.remove();
		};
	}, []);

	return null;
};

export default View3dController;
