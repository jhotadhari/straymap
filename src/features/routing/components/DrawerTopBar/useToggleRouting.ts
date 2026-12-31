/**
 * External dependencies
 */
import { useCallback, useContext, useMemo, useState } from 'react';
import { useMutation, UseMutationOptions } from '@tanstack/react-query';

/**
 * Internal dependencies
 */
import { createRoute } from '../../db/actionsRoute';
import DrawerContext from '../../../drawers/DrawerContext';
import { useAppDispatch, useAppSelector } from '../../../../store/hooks';
import { setIsRouting } from '../../slice';
import { stopRouting, StopRoutingChoice } from '../../stopRouting';
import { selectLastProfiles } from '../../selectors';

const useToggleRouting = ({ routeId }: { routeId?: number }) => {
	const { expand } = useContext(DrawerContext);

	const dispatch = useAppDispatch();

	const lastProfiles = useAppSelector(selectLastProfiles);

	const [isToggling, setIsToggling] = useState(false);

	const createMutationOptions: UseMutationOptions<number | undefined> = useMemo(
		() => ({
			mutationFn: () => createRoute(lastProfiles.profiles[lastProfiles.provider]),
			onMutate: async () => {
				setIsToggling(true);
			},
			onSuccess: async (newRouteId) => {
				if (newRouteId) {
					dispatch(setIsRouting(newRouteId));
				}
			},
			onSettled: () => {
				setIsToggling(false);
			},
		}),
		[
			dispatch,
			lastProfiles,
		]
	);
	const createRouteMutation = useMutation(createMutationOptions);

	const stopMutationOptions: UseMutationOptions<
		void,
		Error,
		{ choice: StopRoutingChoice; routeId?: number }
	> = useMemo(
		() => ({
			mutationFn: async ({ choice, routeId: chosenRouteId }) => {
				expand(false);
				await dispatch(stopRouting(choice, chosenRouteId));
			},
			onMutate: async () => {
				setIsToggling(true);
			},
			onSettled: () => {
				setIsToggling(false);
			},
		}),
		[dispatch, expand]
	);
	const { mutate } = useMutation(stopMutationOptions);
	const handleStopRouting = useCallback(
		(choice: StopRoutingChoice, chosenRouteId = routeId) =>
			mutate({ choice, routeId: chosenRouteId }),
		[mutate, routeId]
	);

	// Stopping this way keeps the route. To ask the user first, use
	// useStopRoutingModal.
	const handleToggleRouting = useCallback(() => {
		if (routeId) {
			handleStopRouting('keep');
		} else {
			createRouteMutation.mutate();
		}
	}, [
		routeId,
		createRouteMutation,
		handleStopRouting,
	]);

	return useMemo(
		() => ({
			isToggling,
			handleToggleRouting,
			handleStopRouting,
		}),
		[
			isToggling,
			handleToggleRouting,
			handleStopRouting,
		]
	);
};

export default useToggleRouting;
