/**
 * The folder listings of the elevation server (the table pages of Apache).
 * Also used by `yarn downloadSources`, so no imports.
 */

const UNITS: Record<string, number> = { '': 1, K: 1024, M: 1024 ** 2 };

/** Folders of a latitude, like `N47`. */
export const parseFolders = (html: string): string[] =>
	[...html.matchAll(/<a href="([NS]\d{2})\/">/g)].map((match) => match[1]!);

/**
 * The tiles of a folder with their size in KiB. The listing has rounded sizes,
 * which is enough for an estimate.
 */
export const parseTiles = (html: string): { tile: string; kib: number }[] =>
	[
		...html.matchAll(
			/<a href="([NS]\d{2}[EW]\d{3})\.hgt\.zip">.*?<\/a><\/td><td[^>]*>[^<]*<\/td><td[^>]*>\s*([\d.]+)([KM]?)\s*</g
		),
	].map(
		([
			,
			tile,
			size,
			unit,
		]) => ({
			tile: tile!,
			kib: Math.max(1, Math.round((Number(size) * UNITS[unit!]!) / 1024)),
		})
	);
