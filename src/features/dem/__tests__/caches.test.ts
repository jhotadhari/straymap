/**
 * Internal dependencies
 */
import { getHillshadingCachePaths } from '../clearHillshadingCaches';
import type { LayerConfig } from '../../baseMap/types';

const layer = (type: string, cacheDirBase?: string) =>
	({ key: type, type, options: { cacheDirBase } }) as unknown as LayerConfig;

describe('hillshading caches', () => {
	const paths = (layers: LayerConfig[], internal?: string) =>
		getHillshadingCachePaths(
			layers,
			internal,
			() => 'shading_1',
			(base, dir) => (base === 'internal' ? (dir ?? '/') : (base ?? '/'))
		);

	it('are those of the hillshading layers', () => {
		expect(
			paths(
				[
					layer('hillshading', 'internal'),
					layer('hillshading', '/sd'),
					layer('mapsforge'),
				],
				'/cache'
			)
		).toEqual(['/cache/shading_1', '/sd/shading_1']);
	});

	it('are never guessed without the cache folder', () => {
		expect(paths([layer('hillshading', 'internal'), layer('hillshading')])).toEqual([]);
	});
});
