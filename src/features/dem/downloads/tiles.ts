/**
 * Which elevation tiles cover an area, and which of them are there. A tile is
 * one degree by one degree and named after its south west corner: `N47E011`.
 */

/** `[west, south, east, north]` in degrees. West is larger than east across the date line. */
export type Bbox = readonly number[];

/** A tile unpacked, 1201 × 1201 heights of two bytes. */
export const UNPACKED_TILE_BYTES = 1201 * 1201 * 2;

const pad = (value: number, length: number) => String(Math.abs(value)).padStart(length, '0');

export const getTileName = (lat: number, lon: number) =>
	`${lat < 0 ? 'S' : 'N'}${pad(lat, 2)}${lon < 0 ? 'W' : 'E'}${pad(lon, 3)}`;

/** Whole degrees from `from` up to, but not including, `to`; at least one. */
const range = (from: number, to: number) => {
	const first = Math.floor(from);
	return Array.from({ length: Math.max(1, Math.ceil(to) - first) }, (_, i) => first + i);
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export const getTiles = ([
	west,
	south,
	east,
	north,
]: Bbox): string[] => {
	const lats = range(clamp(south!, -90, 89), clamp(north!, -90, 90));
	const width = east! >= west! ? east! - west! : east! + 360 - west!;
	const lons =
		width >= 360
			? range(-180, 180)
			: range(west!, west! + width).map((lon) => ((((lon + 180) % 360) + 360) % 360) - 180);
	return lats.flatMap((lat) => lons.map((lon) => getTileName(lat, lon)));
};

export const getTilesOfAreas = (areas: Bbox[]): string[] => [...new Set(areas.flatMap(getTiles))];

const getTileOfPath = (path: string) =>
	/(?:^|\/)([ns]\d{2}[ew]\d{3})\.hgt(\.zip)?$/i.exec(path)?.[1]?.toUpperCase();

/** The tiles that the files of a folder have. */
export const getPresentTiles = (paths: string[]): Set<string> =>
	new Set(paths.map(getTileOfPath).filter((tile): tile is string => !!tile));

/** How many tiles the files have, and how much space the tile files take. */
export const summarizeTiles = (files: { name: string; size?: number }[]) => {
	const tileFiles = files.filter(({ name }) => getTileOfPath(name));
	return {
		count: getPresentTiles(tileFiles.map(({ name }) => name)).size,
		bytes: tileFiles.reduce((sum, { size }) => sum + (size ?? 0), 0),
	};
};

/** The shipped list: per latitude, `E000:963,E001:866` (longitude and KiB). */
export type TileList = { [latitude: string]: string };

export const parseTileList = (list: TileList): Map<string, number> =>
	new Map(
		Object.entries(list).flatMap(([latitude, tiles]) =>
			tiles.split(',').map((tile): [string, number] => {
				const [longitude, kib] = tile.split(':');
				return [latitude + longitude!, Number(kib) * 1024];
			})
		)
	);

export interface AreaPlan {
	present: { tiles: string[]; bytes: number };
	missing: { tiles: { tile: string; size: number }[]; bytes: number };
}

/**
 * The tiles of an area that are there and that can be downloaded, with their
 * size. Tiles that the server doesn't have, mostly sea, are left out.
 */
export const planArea = (
	tiles: string[],
	present: Set<string>,
	sizes: Map<string, number>
): AreaPlan => {
	const there = tiles.filter((tile) => present.has(tile));
	const missing = tiles.flatMap((tile) => {
		const size = sizes.get(tile);
		return !present.has(tile) && size ? [{ tile, size }] : [];
	});
	return {
		present: { tiles: there, bytes: there.length * UNPACKED_TILE_BYTES },
		missing: { tiles: missing, bytes: missing.reduce((sum, { size }) => sum + size, 0) },
	};
};

/** Free space that downloading needs: the unpacked tiles, and one zip on the way. */
export const getNeededBytes = ({ missing }: { missing: Pick<AreaPlan['missing'], 'tiles'> }) =>
	missing.tiles.length * UNPACKED_TILE_BYTES +
	missing.tiles.reduce((max, { size }) => Math.max(max, size), 0);

/** The most tiles that one download can have. */
export const MAX_TILES = 500;

export const isTooLarge = ({ missing }: AreaPlan) => missing.tiles.length > MAX_TILES;

/** The plan after some of its missing tiles turned out to be there. */
export const withoutPresent = (
	{ present, missing }: AreaPlan,
	found: { title: string }[]
): AreaPlan => {
	const names = new Set(found.map(({ title }) => title));
	const tiles = missing.tiles.filter(({ tile }) => !names.has(tile));
	return {
		present: {
			tiles: [...present.tiles, ...names],
			bytes: present.bytes + names.size * UNPACKED_TILE_BYTES,
		},
		missing: { tiles, bytes: tiles.reduce((sum, { size }) => sum + size, 0) },
	};
};
