/**
 * The files of the elevation folders, shared by what shows them: read once
 * while a page or dialog is open, and again after a download.
 */

/**
 * Internal dependencies
 */
import { FsModule } from '../../nativeModules';

export interface TileFile {
	name: string;
	size: number;
}

const EXTENSIONS = ['hgt', 'zip'];

const cache = new Map<string, Promise<TileFile[]>>();
let holders = 0;

/** Keeps what is read while something shows it. Returns how to let go. */
export const holdTileFiles = () => {
	holders++;
	return () => {
		if (--holders === 0) {
			cache.clear();
		}
	};
};

const readDir = async (dir: string): Promise<TileFile[]> => {
	const { paths, sizes } = (await FsModule.listFileSizes(dir, EXTENSIONS)) as {
		paths: string[];
		sizes: number[];
	};
	return paths.map((name, index) => ({ name, size: sizes[index]! }));
};

/** `revision` goes up after a download. */
export const readTileFiles = async (dirs: string[], revision: number): Promise<TileFile[]> => {
	const files = await Promise.all(
		dirs.map((dir) => {
			const key = `${revision} ${dir}`;
			let entry = cache.get(key);
			if (!entry) {
				entry = readDir(dir);
				cache.set(key, entry);
				entry.catch(() => cache.delete(key));
			}
			return entry;
		})
	);
	return files.flat();
};

/** Reads the folders anew, and forgets what was read before. */
export const listTileFiles = async (dirs: string[]): Promise<TileFile[]> => {
	cache.clear();
	return (await Promise.all(dirs.map(readDir))).flat();
};
