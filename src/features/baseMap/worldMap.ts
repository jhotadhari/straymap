/**
 * Internal dependencies
 */
import {
	LayerConfig,
	LayerConfigOptionsMapsforge,
	LayerConfigOptionsOnlineRasterXYZ,
	LayerConfigOptionsRasterMBtiles,
	LayerInfos,
} from './types';

/** The whole globe is on the screen up to the first, and starts to turn flat at the second. */
const WORLD_ZOOM = 3;
const GLOBE_ZOOM_MAX = 5;

/** In degrees. World maps often leave out the poles and a bit at the date line. */
const isWorld = ([
	west,
	south,
	east,
	north,
]: readonly number[]) => west! <= -175 && south! <= -55 && east! >= 175 && north! >= 70;

/** The online maps the app knows: whole world, or only one country or region. */
export interface KnownOnlineUrls {
	world: readonly string[];
	national: readonly string[];
}

/**
 * Whether a layer shows the whole world when the map is zoomed far out.
 * Undefined if that can't be known: for online maps with an address of the
 * user, for files that don't say their area, and before a file was opened.
 */
const isWorldMap = (
	layer: LayerConfig,
	layerInfos: LayerInfos,
	sources: KnownOnlineUrls
): boolean | undefined => {
	const { enabledZoomMin = 0, enabledZoomMax = Infinity } = layer.options;
	if (!layer.visible || enabledZoomMin > WORLD_ZOOM || enabledZoomMax < GLOBE_ZOOM_MAX) {
		return false;
	}

	switch (layer.type) {
		case 'online-raster-xyz': {
			const { url, zoomMin = 0 } = layer.options as LayerConfigOptionsOnlineRasterXYZ;
			if (!url || zoomMin > WORLD_ZOOM) {
				return false;
			}
			if (sources.world.includes(url)) {
				return true;
			}
			// A known map of one country is not the world, whatever its zoom.
			return sources.national.includes(url) ? false : undefined;
		}

		case 'mapsforge':
		case 'raster-MBtiles': {
			const { mapFile } = layer.options as
				LayerConfigOptionsMapsforge | LayerConfigOptionsRasterMBtiles;
			if (!mapFile) {
				return false;
			}
			const { bbox, zoomMin = 0 } = layerInfos[layer.key] ?? {};
			if (zoomMin > WORLD_ZOOM) {
				return false;
			}
			return bbox?.length === 4 ? isWorld(bbox) : undefined;
		}

		default:
			return false;
	}
};

/**
 * Whether one of the layers shows the whole world when the map is zoomed far
 * out. Undefined if none surely does, but one might.
 */
export const hasWorldMap = (
	layers: LayerConfig[],
	layerInfos: LayerInfos,
	sources: KnownOnlineUrls
): boolean | undefined => {
	const results = layers.map((layer) => isWorldMap(layer, layerInfos, sources));
	if (results.includes(true)) {
		return true;
	}
	return results.includes(undefined) ? undefined : false;
};
