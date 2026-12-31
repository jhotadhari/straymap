/**
 * External dependencies
 */
import React, { useCallback, useMemo, useRef, useState } from 'react';

/**
 * Internal dependencies
 */
import { useAppSelector } from '../../../store/hooks';
import { logError } from '../../../lib/utils';
import useToggleRouting from '../components/DrawerTopBar/useToggleRouting';
import StopRoutingModal from '../components/StopRoutingModal';
import { fetchRoutes } from '../db/fetch';
import { selectIsRouting } from '../selectors';
import type { StopRoutingChoice } from '../stopRouting';

/**
 * Asks what to do with the route before route planning stops.
 */
const useStopRoutingModal = () => {
	const isRouting = useAppSelector(selectIsRouting);
	const { isToggling, handleStopRouting } = useToggleRouting({
		routeId: isRouting || undefined,
	});

	// The route the modal asks about, so that it closes when another one
	// gets active.
	const [askingRouteId, setAskingRouteId] = useState<number | null>(null);
	const isCheckingRef = useRef(false);

	const handleStopPress = useCallback(async () => {
		if (!isRouting || isCheckingRef.current) {
			return;
		}
		isCheckingRef.current = true;
		try {
			const route = (await fetchRoutes({ routeId: isRouting }))[0];
			// Such a route has no line, so it couldn't be opened again.
			if ((route?.points.length ?? 0) < 2) {
				handleStopRouting('delete', isRouting);
				return;
			}
		} catch (error) {
			// Ask then, which deletes nothing by itself.
			logError('routing/useStopRoutingModal', error);
		} finally {
			isCheckingRef.current = false;
		}
		setAskingRouteId(isRouting);
	}, [isRouting, handleStopRouting]);

	const handleDismiss = useCallback(() => setAskingRouteId(null), []);

	const handleChoose = useCallback(
		(choice: StopRoutingChoice) => {
			setAskingRouteId(null);
			handleStopRouting(choice, askingRouteId ?? undefined);
		},
		[askingRouteId, handleStopRouting]
	);

	const modalNode = useMemo(
		() => (
			<StopRoutingModal
				visible={!!isRouting && askingRouteId === isRouting}
				onDismiss={handleDismiss}
				onChoose={handleChoose}
			/>
		),
		[
			isRouting,
			askingRouteId,
			handleDismiss,
			handleChoose,
		]
	);

	return useMemo(
		() => ({
			isToggling,
			handleStopPress,
			modalNode,
		}),
		[
			isToggling,
			handleStopPress,
			modalNode,
		]
	);
};

export default useStopRoutingModal;
