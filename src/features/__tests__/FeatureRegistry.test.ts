// jest.setup.js replaces the registry with a stub.
jest.unmock('../FeatureRegistry');

/**
 * Internal dependencies
 */
import type { AppFeature } from '../../types';
import { FeatureRegistry } from '../FeatureRegistry';

const Component = () => null;

const feature = (contributions: Partial<AppFeature> = {}): AppFeature => ({
	selectInitialized: () => true,
	translation: {},
	...contributions,
});

const uiItem = (key: string) => ({ key, label: key, Component });

const widget = (key: string) => ({
	key,
	label: key,
	category: 'general',
	Display: Component,
	defaultMinWidth: 10,
});

const create = (features: Record<string, AppFeature>) => {
	const registry = new FeatureRegistry();
	registry.registerAll(features);
	return registry;
};

const keys = (items: readonly { key?: string }[]) => items.map(({ key }) => key);

describe('checks in development builds', () => {
	it('names the kind, the key and both features of a duplicate', () => {
		expect(() =>
			create({
				first: feature({ dashboardWidgets: [widget('speed')] }),
				second: feature({ dashboardWidgets: [widget('speed')] }),
			})
		).toThrow('second: dashboardWidgets key "speed" is already used by first');
	});

	it.each([
		['uiItems', uiItem('a')],
		['settingsPages', { key: 'a', uiItemKey: 'a' }],
		['settingsControls', { key: 'a', label: 'a', Control: Component }],
		['dashboardWidgets', widget('a')],
		['drawerPanels', { key: 'a' }],
		['bottomDrawerItems', { key: 'a', DisplayComponent: Component }],
		['mapComponents', { key: 'a', Component, priority: 1 }],
		['appOverlays', { key: 'a', Component, priority: 1 }],
		['mapCornerComponents', { key: 'a', Component, priority: 1 }],
		['mapContextMenuSources', { key: 'a', press: 'long', SourceComponent: Component }],
	])('refuses duplicate and empty keys in %s', (kind, item) => {
		expect(() => create({ one: feature({ [kind]: [item, item] }) })).toThrow(
			`one: ${kind} key "a" is already used by one`
		);
		expect(() => create({ one: feature({ [kind]: [{ ...item, key: '' }] }) })).toThrow(
			`one: ${kind} has an entry without a key`
		);
	});

	it('accepts the same key in different kinds', () => {
		expect(() =>
			create({
				one: feature({
					uiItems: [uiItem('maps')],
					drawerPanels: [{ key: 'maps' }],
					settingsPages: [{ key: 'maps', uiItemKey: 'maps' }],
				}),
			})
		).not.toThrow();
	});

	it('refuses a settings page without a UI item in its own feature', () => {
		expect(() =>
			create({
				one: feature({ settingsPages: [{ key: 'page', uiItemKey: 'item' }] }),
				two: feature({ uiItems: [uiItem('item')] }),
			})
		).toThrow('one: settingsPages "page" links to the unknown uiItemKey "item"');
	});

	it('reports all problems at once', () => {
		expect(() =>
			create({
				one: feature({
					drawerPanels: [{}],
					settingsPages: [{ key: 'page', uiItemKey: 'item' }],
				}),
			})
		).toThrow(/without a key[\s\S]*unknown uiItemKey/);
	});

	it('does not run in release builds', () => {
		const globals = globalThis as unknown as { __DEV__: boolean };
		globals.__DEV__ = false;
		try {
			expect(() => create({ one: feature({ drawerPanels: [{}] }) })).not.toThrow();
		} finally {
			globals.__DEV__ = true;
		}
	});
});

describe('settings pages', () => {
	it('finds the UI item by uiItemKey, not by the key of the page', () => {
		const registry = create({
			one: feature({
				uiItems: [uiItem('item')],
				settingsPages: [{ key: 'page', uiItemKey: 'item' }],
			}),
		});
		expect(registry.getSettingsPages()).toEqual([
			{ key: 'page', uiItemKey: 'item', uiItem: uiItem('item') },
		]);
	});
});

describe('order', () => {
	it('sorts by priority, uses 100 without one, and keeps the order of equal ones', () => {
		const source = (key: string, priority?: number) => ({
			key,
			priority,
			press: 'long' as const,
			SourceComponent: Component,
		});
		const registry = create({
			one: feature({ mapContextMenuSources: [source('late', 200), source('default')] }),
			two: feature({ mapContextMenuSources: [source('hundred', 100), source('early', 50)] }),
		});
		expect(keys(registry.getMapContextMenuSources())).toEqual([
			'early',
			'default',
			'hundred',
			'late',
		]);
	});

	it.each([
		['mapComponents', 'getMapComponents'],
		['appOverlays', 'getAppOverlays'],
		['mapCornerComponents', 'getMapCornerComponents'],
	] as const)('sorts %s', (kind, getter) => {
		const registry = create({
			one: feature({
				[kind]: [
					{ key: 'b', Component, priority: 2 },
					{ key: 'a', Component, priority: 1 },
				],
			}),
		});
		expect(keys(registry[getter]())).toEqual(['a', 'b']);
	});

	it('sorts settings pages and settings controls', () => {
		const control = (key: string, priority?: number) => ({
			key,
			priority,
			label: key,
			Control: Component,
		});
		const registry = create({
			one: feature({
				uiItems: [uiItem('late'), uiItem('default')],
				settingsPages: [
					{ key: 'late', uiItemKey: 'late', priority: 200 },
					{ key: 'default', uiItemKey: 'default' },
				],
				settingsControls: [control('late', 200), control('default')],
			}),
			two: feature({
				uiItems: [uiItem('early')],
				settingsPages: [{ key: 'early', uiItemKey: 'early', priority: 50 }],
				settingsControls: [control('early', 50)],
			}),
		});
		expect(keys(registry.getSettingsPages())).toEqual([
			'early',
			'default',
			'late',
		]);
		expect(keys(registry.getSettingsControls())).toEqual([
			'early',
			'default',
			'late',
		]);
	});
});

describe('cache', () => {
	const getters = [
		'getUiItems',
		'getSettingsPages',
		'getSettingsControls',
		'getDashboardWidgets',
		'getDrawerPanels',
		'getBottomDrawerItems',
		'getMapComponents',
		'getAppOverlays',
		'getMapCornerComponents',
		'getMapContextMenuSources',
		'getSystemTagLabels',
	] as const;

	it.each(getters)('%s returns the same object every time', (getter) => {
		const registry = create({ one: feature() });
		expect(registry[getter]()).toBe(registry[getter]());
	});

	it('starts again after another registerAll', () => {
		const registry = create({ one: feature({ systemTagLabels: ['old'] }) });
		expect(registry.getSystemTagLabels()).toEqual(['old']);
		registry.registerAll({ one: feature({ systemTagLabels: ['new'] }) });
		expect(registry.getSystemTagLabels()).toEqual(['new']);
	});

	it('does not keep the empty result from before registerAll', () => {
		const registry = new FeatureRegistry();
		expect(registry.getUiItems()).toEqual([]);
		registry.registerAll({ one: feature({ uiItems: [uiItem('a')] }) });
		expect(keys(registry.getUiItems())).toEqual(['a']);
	});
});
