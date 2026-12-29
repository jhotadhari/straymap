import { limitPoints } from '../utils/limitPoints';

/** A wavy section; every point differs a little from the straight line. */
const section = (start: number, count: number) =>
	Array.from({ length: count }, (_, i) => [
		(start + i) / 10000,
		50 + Math.sin((start + i) / 7) / 1000,
		100 + Math.cos((start + i) / 11) * 20,
	]);

const count = (sections: number[][][]) => sections.reduce((sum, s) => sum + s.length, 0);

describe('limitPoints', () => {
	it('returns sections that fit unchanged', () => {
		const sections = [section(0, 50), section(49, 50)];
		expect(limitPoints(sections, 100)).toBe(sections);
	});

	it('uses the limit, and keeps the ends of every section', () => {
		const sections = [
			section(0, 400),
			section(399, 2),
			section(400, 600),
		];
		const result = limitPoints(sections, 300);

		expect(count(result)).toBeLessThanOrEqual(300);
		expect(count(result)).toBeGreaterThan(290);
		result.forEach((reduced, i) => {
			expect(reduced[0]).toBe(sections[i][0]);
			expect(reduced[reduced.length - 1]).toBe(sections[i][sections[i].length - 1]);
		});
	});

	it('drops points on a straight line first', () => {
		const corner = [
			0.001,
			0.001,
			0,
		];
		const line = [
			...Array.from({ length: 50 }, (_, i) => [
				(i / 50) * 0.001,
				0,
				0,
			]),
			[
				0.001,
				0,
				0,
			],
			corner,
		];
		expect(limitPoints([line], 3)).toEqual([
			[
				line[0],
				line[50],
				corner,
			],
		]);
	});

	it('keeps a summit on a straight line', () => {
		const line = Array.from({ length: 101 }, (_, i) => [
			i / 1000,
			0,
			i === 40 ? 500 : 0,
		]);
		expect(limitPoints([line], 10)[0]).toContainEqual([
			0.04,
			0,
			500,
		]);
	});

	it('handles empty sections and a long line', () => {
		const result = limitPoints([[], section(0, 100000)], 30000);
		expect(result[0]).toEqual([]);
		expect(result[1].length).toBeLessThanOrEqual(30000);
	});
});
