/**
 * The steps to what is there and what is missing of an area.
 */

/**
 * Internal dependencies
 */
import { AreaPlan, Bbox, getPresentTiles, getTilesOfAreas, planArea } from './tiles';

export type Status =
	| { step: 'maps'; done: number; total: number }
	| { step: 'files'; found: number }
	| { step: 'compare' };

export const comparePlan = (areas: Bbox[], paths: string[], sizes: Map<string, number>) =>
	planArea(getTilesOfAreas(areas), getPresentTiles(paths), sizes);

/** Undefined when nobody waits for the result any more. */
export const planForArea = async ({
	getAreas,
	listFiles,
	sizes,
	onStatus,
	isCurrent,
}: {
	getAreas: (onProgress: (done: number, total: number) => void) => Promise<Bbox[]>;
	listFiles: (onFound: (found: number) => void) => Promise<{ name: string }[]>;
	sizes: Map<string, number>;
	onStatus: (status: Status) => void;
	isCurrent: () => boolean;
}): Promise<AreaPlan | 'noArea' | undefined> => {
	const report = (status: Status) => isCurrent() && onStatus(status);
	const areas = await getAreas((done, total) => report({ step: 'maps', done, total }));
	if (!isCurrent()) {
		return undefined;
	}
	if (!areas.length) {
		return 'noArea';
	}
	report({ step: 'files', found: 0 });
	const files = await listFiles((found) => report({ step: 'files', found }));
	if (!isCurrent()) {
		return undefined;
	}
	report({ step: 'compare' });
	return comparePlan(
		areas,
		files.map(({ name }) => name),
		sizes
	);
};
