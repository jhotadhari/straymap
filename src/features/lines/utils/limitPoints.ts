/**
 * Upper bound for the number of points stored in a single LineString.
 *
 * libspatialite (a prebuilt .so — see android/app/src/main/jniLibs) and
 * Hermes both break on very large single geometries: SpatiaLite crashes
 * with a SIGSEGV when reading multi-hundred-thousand-point blobs
 * (gaiaFromSpatiaLiteBlobWkbEx), and Hermes throws "Maximum call stack
 * size exceeded (native stack depth)" when JSON-round-tripping huge
 * coordinate arrays.  Known-good in production: ~35k points.  Known
 * crashing: 61k+.  Cap at 30k to stay clear of both cliffs.
 */
export const LINE_MAX_POINTS = 30000;

const METERS_PER_DEGREE = 111320;

/**
 * Points are compared within blocks of this size.  Douglas-Peucker is
 * quadratic for winding lines; blocks bound that, at the price of one
 * point that is always kept per block.
 */
const BLOCK_POINTS = 500;

/**
 * How much each point matters for the shape: the Douglas-Peucker tolerance
 * (meters, heights included) up to which it is kept.  Ends of blocks, and so
 * of the line, always are.
 */
const getSignificance = (coords: number[][]): Float64Array => {
	const count = coords.length;
	const significance = new Float64Array(count);
	if (!count) {
		return significance;
	}
	const x = new Float64Array(count);
	const y = new Float64Array(count);
	const z = new Float64Array(count);

	const rateBlock = (first: number, last: number) => {
		const lngScale = METERS_PER_DEGREE * Math.cos((coords[first][1] * Math.PI) / 180);
		for (let i = first; i <= last; i++) {
			x[i] = (coords[i][0] - coords[first][0]) * lngScale;
			y[i] = (coords[i][1] - coords[first][1]) * METERS_PER_DEGREE;
			z[i] = coords[i][2] ?? 0;
		}
		significance[first] = Infinity;
		significance[last] = Infinity;

		const rateRange = (from: number, to: number, limit: number) => {
			const bx = x[to] - x[from];
			const by = y[to] - y[from];
			const bz = z[to] - z[from];
			const length2 = bx * bx + by * by + bz * bz;
			let farthest = -1;
			let distance2 = -1;
			for (let i = from + 1; i < to; i++) {
				let dx = x[i] - x[from];
				let dy = y[i] - y[from];
				let dz = z[i] - z[from];
				if (length2 > 0) {
					const along = (dx * bx + dy * by + dz * bz) / length2;
					const t = Math.max(0, Math.min(1, along));
					dx -= bx * t;
					dy -= by * t;
					dz -= bz * t;
				}
				const d2 = dx * dx + dy * dy + dz * dz;
				if (d2 > distance2) {
					distance2 = d2;
					farthest = i;
				}
			}
			if (farthest === -1) {
				return;
			}
			// A point never matters more than the one that split its range.
			const value = Math.min(Math.sqrt(distance2), limit);
			significance[farthest] = value;
			rateRange(from, farthest, value);
			rateRange(farthest, to, value);
		};
		rateRange(first, last, Infinity);
	};

	for (let first = 0; first === 0 || first < count - 1; first += BLOCK_POINTS) {
		rateBlock(first, Math.min(first + BLOCK_POINTS, count - 1));
	}
	return significance;
};

/**
 * Reduce consecutive sections of one line to at most `max` points in total,
 * dropping those that change its shape and heights least.  Every section
 * keeps its first and last point, so the sections stay distinguishable in
 * the joined line.  Returned as they are when they fit.
 *
 * Only for lines that can be computed again, such as planned routes.
 * Recordings and imports are split instead: each of their points counts.
 */
export const limitPoints = (sections: number[][][], max = LINE_MAX_POINTS): number[][][] => {
	const total = sections.reduce((sum, section) => sum + section.length, 0);
	if (total <= max) {
		return sections;
	}
	const significances = sections.map(getSignificance);
	const all = new Float64Array(total);
	let offset = 0;
	significances.forEach((significance) => {
		all.set(significance, offset);
		offset += significance.length;
	});
	all.sort();
	// The most significant point that no longer fits.
	const threshold = all[total - max - 1];
	return sections.map((section, s) =>
		section.filter((_, i) => {
			const value = significances[s][i];
			return value === Infinity || value > threshold;
		})
	);
};
