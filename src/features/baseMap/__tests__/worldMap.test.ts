/**
 * Internal dependencies
 */
import type { LayerConfig, LayerInfo } from '../types';
import { hasWorldMap } from '../worldMap';

const KNOWN = 'https://known.example/{Z}/{X}/{Y}.png';
const NATIONAL = 'https://national.example/{Z}/{X}/{Y}.jpg';
const SOURCES = { world: [KNOWN], national: [NATIONAL] };
const WORLD = [
	-180,
	-85,
	180,
	85,
];
const ANDORRA = [
	1.4,
	42.4,
	1.8,
	42.7,
];

const layer = (type: string, options: object, visible = true) =>
	({
		key: type,
		name: '',
		type,
		visible,
		options: { enabledZoomMin: 1, enabledZoomMax: 20, ...options },
	}) as LayerConfig;

const check = (layers: LayerConfig[], infos: { [key: string]: LayerInfo } = {}) =>
	hasWorldMap(layers, infos, SOURCES);

const mbtiles = (options = {}) =>
	layer('raster-MBtiles', { mapFile: '/world.mbtiles', ...options });

describe('hasWorldMap', () => {
	it('is false without layers', () => {
		expect(check([])).toBe(false);
	});

	it('knows the online maps of the app, but not those of the user', () => {
		expect(check([layer('online-raster-xyz', { url: KNOWN })])).toBe(true);
		expect(check([layer('online-raster-xyz', { url: 'https://my.example' })])).toBe(undefined);
		expect(check([layer('online-raster-xyz', {})])).toBe(false);
		expect(check([layer('online-raster-xyz', { url: KNOWN, zoomMin: 8 })])).toBe(false);
	});

	it('knows that a national online map does not cover the world', () => {
		expect(check([layer('online-raster-xyz', { url: NATIONAL })])).toBe(false);
		expect(
			check([layer('online-raster-xyz', { url: NATIONAL }), layer('hillshading', {})])
		).toBe(false);
		expect(
			check([
				layer('online-raster-xyz', { url: NATIONAL }),
				layer('online-raster-xyz', { url: 'https://my.example' }),
			])
		).toBe(undefined);
	});

	it('takes the area from the file', () => {
		expect(check([mbtiles()], { 'raster-MBtiles': { bbox: WORLD, zoomMin: 1 } })).toBe(true);
		expect(check([mbtiles()], { 'raster-MBtiles': { bbox: ANDORRA } })).toBe(false);
		expect(check([mbtiles()], { 'raster-MBtiles': { bbox: WORLD, zoomMin: 7 } })).toBe(false);
		const mapsforge = layer('mapsforge', { mapFile: '/andorra.map' });
		expect(check([mapsforge], { mapsforge: { bbox: ANDORRA } })).toBe(false);
	});

	it('does not know files without an area, or not opened yet', () => {
		expect(check([mbtiles()], { 'raster-MBtiles': {} })).toBe(undefined);
		expect(check([mbtiles()])).toBe(undefined);
		expect(check([mbtiles({ mapFile: undefined })])).toBe(false);
	});

	it('leaves out layers that are not there when zoomed out', () => {
		const infos = { 'raster-MBtiles': { bbox: WORLD } };
		expect(check([{ ...mbtiles(), visible: false }], infos)).toBe(false);
		expect(check([mbtiles({ enabledZoomMin: 9 })], infos)).toBe(false);
		expect(check([mbtiles({ enabledZoomMax: 4 })], infos)).toBe(false);
	});

	it('needs only one, and hillshading is none', () => {
		const known = layer('online-raster-xyz', { url: KNOWN });
		expect(check([mbtiles(), known])).toBe(true);
		expect(check([layer('hillshading', {})])).toBe(false);
	});
});
