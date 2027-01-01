/**
 * External dependencies
 */
import { useEffect } from 'react';
import type { MapHandleRegistry } from 'react-native-mapsforge-vtm';

/**
 * Wires the map handle to a registry while the map is there.
 *
 * The cleanup names its own handle: after Android creates a new activity, the
 * old React tree can be cleaned up after the new one has wired.
 */
const useWireMapHandle = (registry: MapHandleRegistry, nativeNodeHandle?: number | null) => {
	useEffect(() => {
		if (!nativeNodeHandle) {
			return;
		}
		registry.wire(nativeNodeHandle);
		return () => {
			registry.unwire(nativeNodeHandle);
		};
	}, [registry, nativeNodeHandle]);
};

export default useWireMapHandle;
