/**
 * Internal dependencies
 */
import { save, whenSaved } from '../persist';

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('saving the queue', () => {
	it('is over only when the latest state is written', async () => {
		const written: string[] = [];
		const finishers: (() => void)[] = [];
		const write = (value: string) => () =>
			new Promise<void>((resolve) =>
				finishers.push(() => {
					written.push(value);
					resolve();
				})
			);
		save(write('a'));
		save(write('b'));
		save(write('c'));
		let isSaved = false;
		whenSaved().then(() => (isSaved = true));

		finishers[0]!();
		await tick();
		expect(isSaved).toBe(false);
		finishers[1]!();
		await tick();

		expect(written).toEqual(['a', 'c']);
		expect(isSaved).toBe(true);
	});
});

describe('a write that fails', () => {
	it('is told to who waits, unless a later one worked', async () => {
		const fail = () => Promise.reject(new Error('full'));
		save(fail).catch(() => {});
		await expect(whenSaved()).rejects.toThrow('full');

		save(fail).catch(() => {});
		save(async () => {});
		await expect(whenSaved()).resolves.toBeUndefined();
	});
});
