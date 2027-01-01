/**
 * Internal dependencies
 */
import { getLineOrder } from '../utils/lineOrder';

describe('getLineOrder', () => {
	it('puts older lines on top of newer ones', () => {
		expect(getLineOrder(1, '2026-01-01 10:00:00')).toBeGreaterThan(
			getLineOrder(2, '2026-01-01 10:00:01')
		);
	});

	it('puts the higher id on top within a second', () => {
		const createdAt = '2026-01-01 10:00:00';
		expect(getLineOrder(2, createdAt)).toBeGreaterThan(getLineOrder(1, createdAt));
	});

	it('reads both formats of a date', () => {
		expect(getLineOrder(1, '2026-01-01T10:00:00.000Z')).toBe(
			getLineOrder(1, '2026-01-01 10:00:00')
		);
	});

	it('stays a safe integer, also without a date', () => {
		expect(Number.isSafeInteger(getLineOrder(5_000_000, '2099-12-31 23:59:59'))).toBe(true);
		expect(getLineOrder(3)).toBe(3);
	});
});
