/**
 * External dependencies
 */
import { eq } from 'drizzle-orm';

/**
 * Internal dependencies
 */
import { dbConnection } from '../../dbLoader/DBConnection';
import { routesTable, routingPointsTable } from './schema/schema';
import { withDbErrorHandling, withDbTransaction } from '../../dbLoader/utils';
import { RoutingProfile } from '../types';
import { execDeleteLines } from '../../lines/db/actionsLine';

export const createRoutes = withDbErrorHandling(
	'routing/actionsRoute.createRoutes',
	async (
		newRoutes: {
			line_id?: number;
			profile: RoutingProfile;
		}[]
	) => {
		if (!dbConnection?.drizzle) {
			return;
		}
		const inserted = await dbConnection.drizzle
			.insert(routesTable)
			.values(
				newRoutes.map(({ line_id, profile }) => ({
					line_id: line_id ?? null,
					point_order: [],
					profile,
				}))
			)
			.returning({ id: routesTable.id });
		return inserted;
	}
);

export const createRoute = async (profile: RoutingProfile) => {
	const inserted = await createRoutes([{ profile }]);
	if (!inserted?.length) {
		return undefined;
	}
	return inserted[0].id;
};

export const updateRoute = withDbErrorHandling(
	'routing/actionsRoute.updateRoute',
	async (
		id: number | false | undefined,
		newRoute: Partial<{
			line_id: number | null;
			point_order: number[];
			profile?: RoutingProfile | null;
		}>
	) => {
		if (!id || !dbConnection?.drizzle || !Object.keys(newRoute).length) {
			return;
		}
		const routes = await dbConnection.drizzle
			.select()
			.from(routesTable)
			.where(eq(routesTable.id, id as number))
			.limit(1);
		if (!routes.length) {
			return;
		}
		await dbConnection.drizzle
			.update(routesTable)
			.set({
				...(undefined !== newRoute?.line_id && { line_id: newRoute.line_id }),
				...(undefined !== newRoute?.point_order && { point_order: newRoute.point_order }),
				...(undefined !== newRoute?.profile && { profile: newRoute.profile }),
			})
			.where(eq(routesTable.id, id as number));
	}
);

/** Deletes the route, its waypoints and its line, all or nothing. */
export const deleteRouteAndLine = withDbErrorHandling(
	'routing/actionsRoute.deleteRouteAndLine',
	async (id: number, lineId?: number | null) => {
		const db = dbConnection?.drizzle;
		if (!id || !db) {
			return;
		}
		await withDbTransaction(async (exec) => {
			await exec(db.delete(routingPointsTable).where(eq(routingPointsTable.route_id, id)));
			await exec(db.delete(routesTable).where(eq(routesTable.id, id)));
			lineId && (await execDeleteLines(exec, [lineId]));
		});
	}
);
