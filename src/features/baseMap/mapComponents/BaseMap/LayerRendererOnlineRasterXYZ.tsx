/**
 * External dependencies
 */
import { FC, memo, useCallback } from 'react';
import { LayerBitmapTile, LayerBitmapTileProps } from 'react-native-mapsforge-vtm';

/**
 * Internal dependencies
 */
import { LayerConfig, LayerConfigOptionsOnlineRasterXYZ } from '../../types';
import { stringifyProp, resolveCacheDirBase } from '../../utils';
import useLayerChangeCallback from './useLayerChangeCallback';
import { useMakeLayerBusy } from './useMakeLayerBusy';
import { useAppSelector } from '../../../../store/hooks';
import { selectNeverGoOnline } from '../../../onlineAccess/selectors';

const LayerRendererOnlineRasterXYZ: FC<{
	layer: LayerConfig<LayerConfigOptionsOnlineRasterXYZ>;
	internalCacheDir?: string;
	onLayerChange: (key: string, response: { uuid: string; nativeNodeHandle: number }) => void;
	onLayerCreated?: (layerKey: string, layerType: string) => void;
}> = ({ layer, internalCacheDir, onLayerChange, onLayerCreated }) => {
	const opts = layer.options;

	const hasSource = !!opts.url;
	// Not even tiles from the cache: the layer is what would go online.
	const neverGoOnline = useAppSelector(selectNeverGoOnline);
	const isShown = layer.visible && hasSource && !neverGoOnline;
	useMakeLayerBusy(layer.key, 'online-raster-xyz', isShown);

	const cacheDirBase = resolveCacheDirBase(opts.cacheDirBase, internalCacheDir);

	const handleCreateOrChange = useLayerChangeCallback(layer.key, onLayerChange);

	const handleCreate = useCallback(
		(response: { uuid: string; nativeNodeHandle: number }) => {
			handleCreateOrChange(response);
			onLayerCreated?.(layer.key, 'online-raster-xyz');
		},
		[
			handleCreateOrChange,
			onLayerCreated,
			layer.key,
		]
	);

	if (!isShown) return null;

	return (
		<LayerBitmapTile
			key={layer.key}
			zoomMin={opts.zoomMin}
			zoomMax={opts.zoomMax}
			enabledZoomMin={opts.enabledZoomMin}
			enabledZoomMax={opts.enabledZoomMax}
			url={opts.url ?? ''}
			alpha={opts.alpha}
			cacheSize={opts.cacheSize}
			cacheDirChild={stringifyProp(opts.url || '')}
			cacheDirBase={cacheDirBase as LayerBitmapTileProps['cacheDirBase']}
			onCreate={handleCreate}
			onChange={handleCreateOrChange}
		/>
	);
};

export default memo(LayerRendererOnlineRasterXYZ);
