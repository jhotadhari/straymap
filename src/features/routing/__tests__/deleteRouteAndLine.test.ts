/**
 * Deleting a route and its line is one transaction.
 */

/**
 * Internal dependencies
 */
import { deleteRouteAndLine } from '../db/actionsRoute';
import { dbConnection } from '../../dbLoader/DBConnection';

const mockExecuted: string[][] = [];

jest.mock('../../dbLoader/DBConnection', () => {
	const remove = (table: any) => ({
		where: () => ({
			toSQL: () => ({
				sql: table[require('drizzle-orm').Table.Symbol.Name],
				params: [],
			}),
		}),
	});
	return {
		dbConnection: {
			drizzle: { delete: remove },
			op: { transaction: jest.fn() },
		},
	};
});
jest.mock('../../../components/ErrorToast/service', () => ({ showErrorToast: jest.fn() }));

const transaction = dbConnection.op!.transaction as unknown as jest.Mock;

beforeEach(() => {
	mockExecuted.length = 0;
	transaction.mockReset();
	transaction.mockImplementation(async (callback) => {
		const tables: string[] = [];
		mockExecuted.push(tables);
		await callback({ execute: async (table: string) => tables.push(table) });
	});
});

describe('deleteRouteAndLine', () => {
	it('deletes the route and the line in one transaction', async () => {
		await deleteRouteAndLine(7, 3);

		expect(mockExecuted).toEqual([
			[
				'routing_points',
				'routes',
				'track_points',
				'tracks',
				'line_points',
				'tags_to_lines',
				'lines',
			],
		]);
	});

	it('deletes a route without a line', async () => {
		await deleteRouteAndLine(7, null);

		expect(mockExecuted).toEqual([['routing_points', 'routes']]);
	});
});
