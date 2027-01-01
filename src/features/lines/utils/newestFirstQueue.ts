interface Job {
	start: () => Promise<void>;
	reject: (reason: Error) => void;
	signal?: AbortSignal;
}

/**
 * Runs one job at a time. The database has a single worker thread and a query
 * that was handed over can't be taken back, so jobs wait here instead: the
 * newest runs next, and those aborted meanwhile never start.
 */
export const createNewestFirstQueue = () => {
	const waiting: Job[] = [];
	let isBusy = false;

	const startNext = () => {
		while (!isBusy) {
			const job = waiting.pop();
			if (!job) {
				return;
			}
			if (job.signal?.aborted) {
				job.reject(new Error('Aborted before it started'));
				continue;
			}
			isBusy = true;
			job.start().then(() => {
				isBusy = false;
				startNext();
			});
		}
	};

	return {
		isBusy: () => isBusy,
		run: <T>(job: () => Promise<T>, signal?: AbortSignal): Promise<T> =>
			new Promise<T>((resolve, reject) => {
				waiting.push({
					// Never rejects, the next job has to start in any case.
					start: async () => {
						try {
							resolve(await job());
						} catch (err) {
							reject(err);
						}
					},
					reject,
					signal,
				});
				startNext();
			}),
	};
};
