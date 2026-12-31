/**
 * What is offered when a download is done. A choice of the user is never
 * replaced.
 */

/**
 * Internal dependencies
 */
import type { LayerConfig, MapsforgeProfile } from '../types';

export type MapCategory = 'map' | 'worldMap';

export const hasMapLayer = (layers: LayerConfig[], mapFile: string) =>
	layers.some(({ options }) => (options as { mapFile?: string }).mapFile === mapFile);

/**
 * A regional map goes above the other base layers, a world map below all of
 * them. The first layer of the list is drawn on top.
 */
export const addMapLayer = (
	layers: LayerConfig[],
	layer: LayerConfig,
	category: MapCategory,
	isBase: (layer: LayerConfig) => boolean
): LayerConfig[] => {
	if (category === 'worldMap') {
		return [...layers, layer];
	}
	const firstBase = layers.findIndex(isBase);
	const index = firstBase < 0 ? layers.length : firstBase;
	return [
		...layers.slice(0, index),
		layer,
		...layers.slice(index),
	];
};

/** The one profile that every installation starts with, never changed. */
const isUntouched = ({ name, theme, renderStyle, renderOverlays }: MapsforgeProfile) =>
	name === 'Default' && theme === 'DEFAULT' && !renderStyle && !renderOverlays.length;

/**
 * The first profile is the one that layers use unless another is chosen. The
 * new one only takes that place from a profile the user never touched.
 */
export const addThemeProfile = (
	profiles: MapsforgeProfile[],
	profile: MapsforgeProfile,
	mayBecomeStandard = true
): MapsforgeProfile[] =>
	mayBecomeStandard && profiles.length === 1 && isUntouched(profiles[0]!)
		? [profile, ...profiles]
		: [...profiles, profile];
