const tails = new Map<number, Promise<unknown>>();

/**
 * Runs `fn` after all earlier calls for the same route are done. For writes
 * which would leave data behind if the route changed in between.
 */
export const withRouteLock = <T>(routeId: number, fn: () => Promise<T>): Promise<T> => {
	const result = (tails.get(routeId) ?? Promise.resolve()).then(fn);
	const tail: Promise<void> = result
		.then(
			() => {},
			() => {}
		)
		.then(() => {
			if (tails.get(routeId) === tail) {
				tails.delete(routeId);
			}
		});
	tails.set(routeId, tail);
	return result;
};
