/**
 * Internal dependencies
 */
import type { AppFeature } from '../types';

/** Everything a feature registers as a list of entries with a key. */
const KEYED_KINDS = [
	'uiItems',
	'settingsPages',
	'settingsControls',
	'dashboardWidgets',
	'drawerPanels',
	'bottomDrawerItems',
	'mapComponents',
	'appOverlays',
	'mapCornerComponents',
	'mapContextMenuSources',
	'onlineAccess',
] as const satisfies readonly (keyof AppFeature)[];

/**
 * Throws when features register something that would silently go missing or
 * be ambiguous: an entry without a key, a key that is used twice within one
 * kind, or a settings page that links to a UiItem its feature doesn't have.
 * Lists all problems at once.
 */
export const validateFeatures = (features: Record<string, AppFeature>): void => {
	const problems: string[] = [];

	for (const kind of KEYED_KINDS) {
		const owners = new Map<string, string>();
		for (const [featureKey, feature] of Object.entries(features)) {
			for (const { key } of feature[kind] ?? []) {
				if (!key) {
					problems.push(`${featureKey}: ${kind} has an entry without a key`);
				} else if (owners.has(key)) {
					problems.push(
						`${featureKey}: ${kind} key "${key}" is already used by ${owners.get(key)}`
					);
				} else {
					owners.set(key, featureKey);
				}
			}
		}
	}

	for (const [featureKey, feature] of Object.entries(features)) {
		for (const { key, uiItemKey } of feature.settingsPages ?? []) {
			if (!feature.uiItems?.some((uiItem) => uiItem.key === uiItemKey)) {
				problems.push(
					`${featureKey}: settingsPages "${key}" links to the unknown uiItemKey "${uiItemKey}"`
				);
			}
		}
	}

	if (problems.length) {
		throw new Error(['Invalid features:', ...problems].join('\n- '));
	}
};
