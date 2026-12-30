/**
 * External dependencies
 */
import type { ColorRamp } from 'react-native-mapsforge-vtm-ext-path-color-ramp';

/**
 * Internal dependencies
 */
import type {
	AppFeature,
	AppMode,
	AppOverlayDescriptor,
	BottomDrawerItem,
	DashboardWidget,
	DrawerPanel,
	MapComponentDescriptor,
	MapContextMenuSource,
	MapCornerComponentDescriptor,
	SettingsControlFragment,
	UiItem,
} from '../types';
import type { RootState } from '../store/store';
import type { SettingsPage } from './ui/types';
import { validateFeatures } from './validateFeatures';

const DEFAULT_PRIORITY = 100;

/** Lower priority first. Entries with the same priority keep their order. */
const sortByPriority = <T extends { priority?: number }>(items: T[]): T[] =>
	[...items].sort((a, b) => (a.priority ?? DEFAULT_PRIORITY) - (b.priority ?? DEFAULT_PRIORITY));

const unique = <T>(items: T[]): T[] => [...new Set(items)];

/** Entries without a key are left out, later entries replace earlier ones. */
const indexByKey = <T extends { key?: string }>(items: T[]): Record<string, T> => {
	const record: Record<string, T> = {};
	for (const item of items) {
		if (item.key) {
			record[item.key] = item;
		}
	}
	return record;
};

/**
 * Singleton registry that collects extension points from all features.
 *
 * Populated once at module-init time via {@link registerAll}. Everything
 * that doesn't depend on the state is built on first use and then shared:
 * consumers get the same object every time, so they need no `useMemo`, and
 * must not change it.
 */
export class FeatureRegistry {
	private _features: Record<string, AppFeature> | null = null;
	private _cache = new Map<string, unknown>();

	/**
	 * Called once during initialization with the full features map.
	 * Development builds throw when the features don't fit together.
	 */
	registerAll(features: Record<string, AppFeature>): void {
		if (__DEV__) {
			validateFeatures(features);
		}
		this._features = features;
		this._cache.clear();
	}

	private features(): AppFeature[] {
		return Object.values(this._features ?? {});
	}

	/** Collects what the features contribute to one extension point. */
	private collect<T>(pick: (feature: AppFeature) => readonly T[] | undefined): T[] {
		return this.features().flatMap((feature) => pick(feature) ?? []);
	}

	/** Builds a value once. Before {@link registerAll} nothing is kept. */
	private cached<T>(name: string, build: () => T): T {
		if (!this._features) {
			return build();
		}
		if (!this._cache.has(name)) {
			this._cache.set(name, build());
		}
		return this._cache.get(name) as T;
	}

	/** Returns all uiItems from all features. */
	getUiItems(): readonly UiItem[] {
		return this.cached('uiItems', () => this.collect((feature) => feature.uiItems));
	}

	/**
	 * Returns all settings pages from all features, sorted by priority.
	 * Each entry is a {@link SettingsPage} combining the feature's
	 * {@link SettingsPageDescriber} with its matching {@link UiItem}
	 * (resolved via uiItemKey). Rendered by the main Settings screen
	 * with dividers between 1000-priority blocks.
	 */
	getSettingsPages(): readonly SettingsPage[] {
		return this.cached('settingsPages', () =>
			sortByPriority(
				this.collect((feature) =>
					feature.settingsPages?.flatMap((settingsPage): SettingsPage[] => {
						const uiItem = feature.uiItems?.find(
							({ key }) => key === settingsPage.uiItemKey
						);
						return uiItem ? [{ ...settingsPage, uiItem }] : [];
					})
				)
			)
		);
	}

	/** Returns all settings control fragments, sorted by priority. */
	getSettingsControls(): readonly SettingsControlFragment[] {
		return this.cached('settingsControls', () =>
			sortByPriority(this.collect((feature) => feature.settingsControls))
		);
	}

	/** Returns all dashboard widgets as a keyed record (widgetKey → definition). */
	getDashboardWidgets(): Readonly<Record<string, DashboardWidget>> {
		return this.cached('dashboardWidgets', () =>
			indexByKey(this.collect<DashboardWidget>((feature) => feature.dashboardWidgets))
		);
	}

	/** Returns all drawer panels as a keyed record (panelKey → definition). */
	getDrawerPanels(): Readonly<Record<string, DrawerPanel>> {
		return this.cached('drawerPanels', () =>
			indexByKey(this.collect((feature) => feature.drawerPanels))
		);
	}

	/** Returns all bottom drawer items as a keyed record (itemKey → definition). */
	getBottomDrawerItems(): Readonly<Record<string, BottomDrawerItem>> {
		return this.cached('bottomDrawerItems', () =>
			indexByKey(this.collect((feature) => feature.bottomDrawerItems))
		);
	}

	/** Returns map components (rendered inside MapContainer), sorted by priority. */
	getMapComponents(): readonly MapComponentDescriptor[] {
		return this.cached('mapComponents', () =>
			sortByPriority(this.collect((feature) => feature.mapComponents))
		);
	}

	/** Returns app overlays (rendered above the map), sorted by priority. */
	getAppOverlays(): readonly AppOverlayDescriptor[] {
		return this.cached('appOverlays', () =>
			sortByPriority(this.collect((feature) => feature.appOverlays))
		);
	}

	/** Returns map corner components, sorted by priority. */
	getMapCornerComponents(): readonly MapCornerComponentDescriptor[] {
		return this.cached('mapCornerComponents', () =>
			sortByPriority(this.collect((feature) => feature.mapCornerComponents))
		);
	}

	/** Returns all map context-menu sources, sorted by priority. */
	getMapContextMenuSources(): readonly MapContextMenuSource[] {
		return this.cached('mapContextMenuSources', () =>
			sortByPriority(this.collect((feature) => feature.mapContextMenuSources))
		);
	}

	/** Returns all modes declared by all features, de-duplicated. */
	getAllModes(): readonly AppMode[] {
		return this.cached('modes', () => unique(this.collect((feature) => feature.modes)));
	}

	/** Returns all system-protected tag labels from all features, de-duplicated. */
	getSystemTagLabels(): readonly string[] {
		return this.cached('systemTagLabels', () =>
			unique(this.collect((feature) => feature.systemTagLabels))
		);
	}

	/** Returns the set of currently active modes from all features. */
	getActiveModes(state: RootState): AppMode[] {
		return unique(this.collect((feature) => feature.selectActiveModes?.(state)));
	}

	/**
	 * Returns all feature-owned line IDs aggregated into a single record.
	 * Keys are feature-specific names (e.g. 'routing', 'trackRecording'),
	 * values are the line IDs. Aggregated across all features that implement
	 * `selectSystemLineIds`.
	 */
	getSystemLineIds(state: RootState): Record<string, number> {
		const ids: Record<string, number> = {};
		for (const feature of this.features()) {
			if (feature.selectSystemLineIds) {
				const featureIds = feature.selectSystemLineIds(state);
				for (const [key, lineId] of Object.entries(featureIds)) {
					if (lineId != null) {
						ids[key] = lineId;
					}
				}
			}
		}
		return ids;
	}

	/**
	 * Returns all feature-declared per-line colour ramps aggregated into
	 * a single record (line ID → ColorRamp). Null/undefined entries are
	 * skipped. Mirrors {@link getSystemLineIds} but keyed by line ID —
	 * a line can be ramp-rendered without being feature-owned.
	 */
	getLineColorRamps(state: RootState): Record<number, ColorRamp> {
		const ramps: Record<number, ColorRamp> = {};
		for (const feature of this.features()) {
			if (feature.selectLineColorRamps) {
				const featureRamps = feature.selectLineColorRamps(state);
				for (const [lineId, colorRamp] of Object.entries(featureRamps)) {
					if (colorRamp && Number.isFinite(Number(lineId))) {
						ramps[Number(lineId)] = colorRamp;
					}
				}
			}
		}
		return ramps;
	}
}

export const featureRegistry = new FeatureRegistry();
