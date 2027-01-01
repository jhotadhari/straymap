/**
 * Internal dependencies
 */
import {
	getSourceZoomMax,
	sourceOptions,
	sourceUrlsByCoverage,
} from '../components/controls/layers/LayerControlOnlineRasterXYZ';
import { defaults } from '../defaults';

const withUrl = sourceOptions.filter(({ url }) => !!url);
const national = withUrl.filter(({ national }) => national);

describe('online raster sources', () => {
	it('has a credit for every source', () => {
		withUrl.forEach((source) => expect(source.Attribution).toBeDefined());
	});

	it('uses the placeholders in uppercase', () => {
		withUrl.forEach(({ url }) => {
			expect(url).toMatch(/\{Z\}/);
			expect(url).toMatch(/\{X\}/);
			expect(url).toMatch(/\{Y\}/);
		});
	});

	it('sets the zoom max of a picked source: its own, else the default, custom keeps', () => {
		const defaultZoomMax = defaults.layerConfigOptions['online-raster-xyz'].zoomMax;
		expect(getSourceZoomMax('USGSImagery')).toBe(16);
		expect(getSourceZoomMax('IGNOrthophotos')).toBe(19);
		expect(getSourceZoomMax('PNOAOrthophotos')).toBe(19);
		expect(getSourceZoomMax('EOXSentinel2Cloudless2016')).toBe(14);
		expect(getSourceZoomMax('EsriWorldImagery')).toBe(defaultZoomMax);
		expect(getSourceZoomMax('OpenStreetMap')).toBe(defaultZoomMax);
		expect(getSourceZoomMax('custom')).toBeUndefined();
		expect(getSourceZoomMax('unknown')).toBeUndefined();
	});

	it('has no Google sources any more', () => {
		expect(sourceOptions.some(({ key }) => key.startsWith('Google'))).toBe(false);
	});

	it('lists national sources apart from the world maps', () => {
		expect(national.map(({ label }) => label)).toEqual([
			'USGS Imagery (US)',
			'IGN Orthophotos (France)',
			'PNOA Orthophotos (Spain)',
			'basemap.at Orthofoto (Austria)',
			'SWISSIMAGE (Switzerland)',
			'PDOK Luchtfoto (Netherlands)',
		]);
		national.forEach(({ url }) => {
			expect(sourceUrlsByCoverage.national).toContain(url);
			expect(sourceUrlsByCoverage.world).not.toContain(url);
		});
	});

	it('counts the world maps as world, the national ones not', () => {
		const world = withUrl.filter(({ national }) => !national).map(({ url }) => url);
		expect(sourceUrlsByCoverage.world).toEqual(world);
		expect(sourceUrlsByCoverage.world).toContain(
			'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{Z}/{Y}/{X}.jpg'
		);
		expect(sourceUrlsByCoverage.world).toContain(
			'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{Z}/{Y}/{X}'
		);
	});
});
