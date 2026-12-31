/**
 * Hillshading tiles that were drawn without elevation files are blank, and
 * stay in the cache on disk. They have to go when files are added.
 */

/**
 * Internal dependencies
 */
import { FsModule } from '../../nativeModules';
import { logError } from '../../lib/utils';
import type { LayerConfig, LayerConfigOptionsHillshading } from '../baseMap/types';

export const getHillshadingCachePaths = (
	layers: LayerConfig[],
	internalCacheDir: string | undefined,
	getChild: (options: LayerConfigOptionsHillshading) => string,
	resolveBase: (base: string | undefined, internal: string | undefined) => string
): string[] => {
	const paths = layers
		.filter(({ type }) => type === 'hillshading')
		.map(({ options }) => {
			const opts = options as LayerConfigOptionsHillshading;
			const base = resolveBase(opts.cacheDirBase, internalCacheDir);
			// `/` stands for the cache folder of the app.
			const dir = base === '/' ? internalCacheDir : base;
			return dir ? `${dir}/${getChild(opts)}` : undefined;
		});
	return [...new Set(paths.filter((path): path is string => !!path))];
};

export const clearHillshadingCaches = async (paths: string[]) => {
	await Promise.all(
		paths.map((path) =>
			FsModule.deleteDir(path).catch((err) => logError('clearHillshadingCaches', err))
		)
	);
};
