/**
 * External dependencies
 */
import { useContext, useEffect } from 'react';
import { useMap } from 'react-native-mapsforge-vtm';

/**
 * Internal dependencies
 */
import { AppContext, MapContext } from '../../../Context';
import { SWITCH_DURATION_MS } from '../constants';
import { isTurnedFromAbove } from '../utils';

const POLL_MS = 250;

/**
 * Swings the map back to north when it was tilted back to the view from above.
 * The map doesn't report when the fingers are lifted, so this waits until the
 * map rests.
 */
const useNorthUpFromAbove = (isEnabled: boolean) => {
	const { mapViewNativeNodeHandle } = useContext(AppContext);
	const { currentMapEventRef } = useContext(MapContext);
	const { easeTo } = useMap(mapViewNativeNodeHandle);

	useEffect(() => {
		if (!isEnabled) {
			return;
		}
		let last = currentMapEventRef.current;
		const interval = setInterval(() => {
			const current = currentMapEventRef.current;
			// Each map event is a new object
			const isResting = current === last;
			last = current;
			if (isResting && isTurnedFromAbove(current)) {
				easeTo({ bearing: 0, tilt: 0 }, { duration: SWITCH_DURATION_MS }).catch(() => {});
			}
		}, POLL_MS);
		return () => clearInterval(interval);
	}, [
		isEnabled,
		currentMapEventRef,
		easeTo,
	]);
};

export default useNorthUpFromAbove;
