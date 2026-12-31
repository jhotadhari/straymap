/**
 * One write at a time, always of the latest state: a long queue changes often.
 * No timers, they don't run while the app is in the background.
 */

/**
 * Internal dependencies
 */
import { logError } from '../../lib/utils';

let write: (() => Promise<unknown>) | undefined;
let writing: Promise<void> | undefined;

const drain = async () => {
	try {
		while (write) {
			const current = write;
			write = undefined;
			await current();
		}
	} catch (err) {
		logError('downloads/persist', err);
	} finally {
		writing = undefined;
	}
};

export const save = (next: () => Promise<unknown>) => {
	write = next;
	return (writing ??= drain());
};

/** Resolves when what was to be saved is written. */
export const whenSaved = () => writing ?? Promise.resolve();
