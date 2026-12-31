/**
 * Internal dependencies
 */
import type { AppThunk } from '../../store/store';
import { dbConnection } from '../dbLoader/DBConnection';
import { cleanupDeletedLines } from '../lines/utils/cleanupDeletedLines';
import { deleteLines } from '../lines/db/actionsLine';
import { cancelLineGeomQueries, cancelLinesQueries } from '../lines/db/queryFns';
import { setLineSelected } from '../lines/slice';
import { deleteRoute } from './db/actionsRoute';
import { fetchRoutes } from './db/fetch';
import { routesAwaitingLine, withRouteLock } from './routeLock';
import { selectIsRouting, selectRoutingLineId } from './selectors';
import { setIsRouting } from './slice';

/**
 * What happens to the route when route planning stops:
 *	- keep: route and line stay, the line stays on the map.
 *	- removeFromMap: route and line stay, the line is deselected.
 *	- delete: waypoints, route and line are deleted.
 */
export type StopRoutingChoice = 'keep' | 'removeFromMap' | 'delete';

const fetchLineId = async (routeId: number) => (await fetchRoutes({ routeId }))[0]?.line_id;

const deleteRouteWithLine =
	(routeId: number): AppThunk<Promise<void>> =>
	async (dispatch) => {
		const queryClient = dbConnection.queryClient!;
		const lineId = await withRouteLock(routeId, async () => {
			// Read inside the lock: a running calculation may just have
			// created the line.
			const id = await fetchLineId(routeId);
			await cancelLinesQueries(queryClient);
			await cancelLineGeomQueries(queryClient);
			await queryClient.cancelQueries({ queryKey: ['route', routeId] });
			if (id) {
				await queryClient.cancelQueries({ queryKey: ['routeForLine', id] });
				dispatch(setLineSelected(id, false));
			}
			await deleteRoute(routeId);
			id && (await deleteLines([id]));
			return id;
		});
		await queryClient.invalidateQueries({ queryKey: ['route', routeId] });
		if (lineId) {
			await queryClient.invalidateQueries({ queryKey: ['routeForLine', lineId] });
			await dispatch(cleanupDeletedLines([lineId]));
		}
	};

export const stopRouting =
	(
		choice: StopRoutingChoice,
		/** The route the choice was made for. Nothing happens if it isn't active any more. */
		expectedRouteId?: number
	): AppThunk<Promise<void>> =>
	async (dispatch, getState) => {
		const routeId = selectIsRouting(getState());
		if (!routeId || (undefined !== expectedRouteId && routeId !== expectedRouteId)) {
			return;
		}
		routesAwaitingLine.delete(routeId);
		if ('keep' === choice && !selectRoutingLineId(getState())) {
			routesAwaitingLine.add(routeId);
		}
		if ('delete' === choice) {
			dispatch(setIsRouting(false, { skipLineCleanup: true }));
			await dispatch(deleteRouteWithLine(routeId));
			return;
		}
		// Read before stopping, the reducer clears it. It is still empty
		// while a route is being restored.
		const lineId =
			'removeFromMap' === choice
				? (selectRoutingLineId(getState()) ?? (await fetchLineId(routeId)))
				: undefined;
		dispatch(setIsRouting(false));
		lineId && dispatch(setLineSelected(lineId, false));
	};
