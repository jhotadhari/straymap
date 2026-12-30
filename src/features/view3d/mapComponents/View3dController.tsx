/**
 * External dependencies
 */
import { FC, useContext, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useMap } from 'react-native-mapsforge-vtm';

/**
 * Internal dependencies
 */
import { AppContext } from '../../../Context';
import { useAppSelector } from '../../../store/hooks';
import { confirmStart, START_OK_MS } from '../connectStorage';
import { SWITCH_DURATION_MS } from '../constants';
import { selectIsRotationEnabled, selectIsTiltEnabled } from '../selectors';

/**
 * Moves the map back when tilting or rotating is switched off: after that, the
 * user couldn't do it. Terrain and globe are props of the MapContainer, see
 * AppView.
 */
const View3dController: FC = () => {
	const { mapViewNativeNodeHandle } = useContext(AppContext);
	const { easeTo, jumpTo } = useMap(mapViewNativeNodeHandle);

	const isTiltEnabled = useAppSelector(selectIsTiltEnabled);
	const isRotationEnabled = useAppSelector(selectIsRotationEnabled);

	// Not when the map is created
	const isFirstRef = useRef(true);
	useEffect(() => {
		if (isFirstRef.current) {
			isFirstRef.current = false;
			return;
		}
		if (isTiltEnabled && isRotationEnabled) {
			return;
		}
		const view = {
			...(!isTiltEnabled && { tilt: 0 }),
			...(!isRotationEnabled && { bearing: 0 }),
		};
		easeTo(view, { duration: SWITCH_DURATION_MS }).catch(() => {});
		// A touch or a new position in center mode stops the movement, but the
		// map has to get there.
		const timeout = setTimeout(() => {
			jumpTo(view).catch(() => {});
		}, SWITCH_DURATION_MS + 100);
		return () => clearTimeout(timeout);
	}, [
		isTiltEnabled,
		isRotationEnabled,
		easeTo,
		jumpTo,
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
