/**
 * Internal dependencies
 */
import { addMapLayer, addThemeProfile, hasMapLayer } from '../downloads/apply';
import type { LayerConfig, MapsforgeProfile } from '../types';

const layer = (key: string, type: string, mapFile?: string) =>
	({ key, type, name: '', visible: true, options: { mapFile } }) as LayerConfig;

const isBase = ({ type }: LayerConfig) => type === 'mapsforge';

const profile = (name: string, theme = 'DEFAULT'): MapsforgeProfile => ({
	key: name,
	name,
	theme,
	renderStyle: null,
	renderOverlays: [],
});

const keys = (items: { key: string }[]) => items.map(({ key }) => key);

describe('after a download', () => {
	const layers = [layer('shade', 'hillshading'), layer('old', 'mapsforge', '/old.map')];

	it('knows whether a file is a layer already', () => {
		expect(hasMapLayer(layers, '/old.map')).toBe(true);
		expect(hasMapLayer(layers, '/new.map')).toBe(false);
	});

	it('adds a map above the other maps and a world map below all', () => {
		const added = layer('new', 'mapsforge');

		expect(keys(addMapLayer(layers, added, 'map', isBase))).toEqual([
			'shade',
			'new',
			'old',
		]);
		expect(keys(addMapLayer(layers, added, 'worldMap', isBase))).toEqual([
			'shade',
			'old',
			'new',
		]);
	});

	it('uses the new profile instead of an untouched one', () => {
		expect(keys(addThemeProfile([profile('Default')], profile('Elevate')))).toEqual([
			'Elevate',
			'Default',
		]);
	});

	it('only appends a theme that must not become the standard', () => {
		expect(keys(addThemeProfile([profile('Default')], profile('Alti'), false))).toEqual([
			'Default',
			'Alti',
		]);
	});

	it('leaves a profile of the user the first', () => {
		expect(
			keys(addThemeProfile([profile('Default', 'MOTORIDER')], profile('Elevate')))
		).toEqual(['Default', 'Elevate']);
		expect(keys(addThemeProfile([profile('a'), profile('b')], profile('c')))).toEqual([
			'a',
			'b',
			'c',
		]);
	});
});
