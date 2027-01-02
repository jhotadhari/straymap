/**
 * External dependencies
 */
import { FC, useCallback, useMemo } from 'react';
import { TouchableHighlight, ViewStyle } from 'react-native';
import { useTheme, Icon } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { sprintf } from 'sprintf-js';

/**
 * Internal dependencies
 */
import InfoLabelRow from '../../../../../components/generic/infoWrapper/InfoLabelRow';
import { LayerConfig } from '../../../types';
import { DRAWER_ICON_SIZE } from '../../../../../constants';

const VisibilityControl: FC<{
	style?: ViewStyle;
	layer: LayerConfig;
	updateLayer: (newLayer: LayerConfig) => void;
	/** Name of the layer for screen readers, in a list of layers. */
	name?: string;
}> = ({ style, layer, updateLayer, name }) => {
	const theme = useTheme();
	const { t } = useTranslation();

	const handlePress = useCallback(() => {
		updateLayer({
			...layer,
			visible: !layer.visible,
		});
	}, [layer, updateLayer]);

	const styleTouchable = useMemo(
		() => ({ borderRadius: theme.roundness, ...style }),
		[theme, style]
	);

	return (
		<TouchableHighlight
			underlayColor={theme.colors.elevation.level3}
			onPress={handlePress}
			accessibilityLabel={
				name
					? sprintf(t(layer.visible ? 'a11y.hideX' : 'a11y.showX'), name)
					: t(layer.visible ? 'baseMap.a11y.hideLayer' : 'baseMap.a11y.showLayer')
			}
			style={styleTouchable}
		>
			<Icon
				source={layer?.visible ? 'eye-outline' : 'eye-off-outline'}
				size={DRAWER_ICON_SIZE}
			/>
		</TouchableHighlight>
	);
};

export const VisibilityRowControl: FC<{
	layer: LayerConfig;
	updateLayer: (newLayer: LayerConfig) => void;
}> = ({ layer, updateLayer }) => {
	const { t } = useTranslation();
	return (
		<InfoLabelRow
			label={t('baseMap.visibility')}
			Info={t('baseMap.hint.visibility')}
		>
			<VisibilityControl
				layer={layer}
				updateLayer={updateLayer}
			/>
		</InfoLabelRow>
	);
};

export default VisibilityControl;
