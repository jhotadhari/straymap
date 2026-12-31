/**
 * One write at a time, always of the latest state: a long queue changes often.
 * No timers, they don't run while the app is in the background.
 */

let write: (() => Promise<unknown>) | undefined;
let writing: Promise<void> | undefined;

/** Fails if the latest state could not be written. */
const drain = async () => {
	let failure: { error: unknown } | undefined;
	try {
		while (write) {
			const current = write;
			write = undefined;
			try {
				await current();
				failure = undefined;
			} catch (error) {
				failure = { error };
			}
		}
	} finally {
		writing = undefined;
	}
	if (failure) {
		throw failure.error;
	}
};

export const save = (next: () => Promise<unknown>) => {
	write = next;
	return (writing ??= drain());
};

/** Resolves when what was to be saved is written. */
export const whenSaved = () => writing ?? Promise.resolve();
