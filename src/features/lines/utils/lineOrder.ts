/** More ids than this would reach into the order of the second before. */
const IDS_PER_SECOND = 2 ** 21;

/**
 * Position of a line in the stack on the map, a higher one is drawn on top. It
 * only depends on the line itself, so it stays when other lines come or go.
 *
 * Older lines are on top of newer ones. Lines of the same second, as an import
 * creates them, are stacked by id, the highest on top.
 *
 * `createdAt` is UTC, as SQLite's current_timestamp or ISO-8601. The result
 * stays within the safe integers.
 */
export const getLineOrder = (id: number, createdAt?: string | null): number => {
	const parts = createdAt?.match(/^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d):(\d\d)/);
	const seconds = parts
		? Date.UTC(
				Number(parts[1]),
				Number(parts[2]) - 1,
				Number(parts[3]),
				Number(parts[4]),
				Number(parts[5]),
				Number(parts[6])
			) / 1000
		: 0;
	return (id % IDS_PER_SECOND) - seconds * IDS_PER_SECOND;
};
