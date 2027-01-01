/**
 * External dependencies
 */
import React, { FC, ReactElement, useCallback, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { get } from 'lodash-es';
import { useTranslation } from 'react-i18next';

/**
 * react-native-mapsforge-vtm dependencies
 */
import ContrastIcon from '../../../components/generic/primitives/ContrastIcon';
import InfoButton from '../../../components/generic/infoWrapper/InfoButton';
import { sourceOptions } from '../components/controls/layers/LayerControlOnlineRasterXYZ';
import { useAppSelector } from '../../../store/hooks';
import { selectHgtDirPath, selectLayerInfos, selectLayers } from '../selectors';
import { LayerConfig, LayerInfo } from '../types';
import { getLayerLabel } from '../utils';

type AttributionConf = {
	key: string;
	name: string;
	type: string;
	Component: () => ReactElement;
};

/** What is shown of a {@link LayerInfo}, the rest is not for users. */
const ATTRIBUTION_KEYS = [
	'attribution',
	'description',
	'comment',
	'createdBy',
] as const;

const LayerInfoComponent = ({ layerInfo }: { layerInfo: null | LayerInfo }) => {
	const { t } = useTranslation();
	if (!layerInfo) {
		return null;
	}
	return (
		<View>
			{ATTRIBUTION_KEYS.map((key) => {
				if (!get(layerInfo, key)) {
					return null;
				}
				return (
					<View key={key}>
						<Text>
							{'createdBy' === key ? t('baseMap.createdBy') + ': ' : ''}
							{get(layerInfo, key)}
						</Text>
					</View>
				);
			})}
		</View>
	);
};

const Inner = ({ layerInfos }: { layerInfos: { [value: string]: LayerInfo } }) => {
	const { t } = useTranslation();

	const layers = useAppSelector(selectLayers);
	const appHgtDirPath = useAppSelector(selectHgtDirPath);

	const attributions: AttributionConf[] = layers
		.filter((layer) => {
			return layer.type && layer.visible;
		})
		.map((layer: LayerConfig) => {
			const labelResult = getLayerLabel(layer, {
				fallback: 'baseMap.label',
				appHgtDirPath,
			});
			const name = labelResult ? t(labelResult.key, labelResult.params ?? {}) : '';
			switch (layer.type) {
				case 'online-raster-xyz':
					return {
						key: layer.key,
						name,
						type: layer.type,
						Component: get(
							sourceOptions.find((opt) => opt.url === get(layer.options, 'url', '')),
							'Attribution',
							false
						),
					};
				case 'raster-MBtiles':
				case 'mapsforge':
					return {
						key: layer.key,
						name,
						type: layer.type,
						Component: () => (
							<LayerInfoComponent layerInfo={get(layerInfos, layer.key)} />
						),
					};
				case 'hillshading':
					// no idea how to get some info. Let's skip that.
					break;
			}
			return false;
		})
		.filter((a) => !!a && !!a.Component) as AttributionConf[];

	return (
		<View>
			{attributions.map((attribution, index) => {
				const Component = attribution.Component;
				return (
					<View
						key={attribution.key}
						style={
							index + 1 !== attributions.length
								? styles.attributionSpacing
								: undefined
						}
					>
						<Text>
							{t('baseMap.layer', { count: 1 })}: {attribution.name}
						</Text>
						<Text>[{attribution.type}]</Text>
						<View style={styles.componentWrapper}>
							<Component />
						</View>
					</View>
				);
			})}
		</View>
	);
};

const buttonSize = 18;

/** Of Paper's IconButton: the icon with its padding, and the margin at the sides. */
const outerSize = buttonSize + 2 * 8;
const marginHorizontal = 6;

/** One pixel more on each side of the button's line */
const edgeSize = outerSize + 2;

const renderIcon = (color: string) => (
	<Icon
		source="information-variant"
		color={color}
		size={buttonSize * 1.5}
	/>
);

const MapLayersAttribution: FC<{}> = () => {
	const theme = useTheme();
	const { t } = useTranslation();

	const layerInfos = useAppSelector(selectLayerInfos);

	// Dark lines with a light edge, visible in front of light maps and dark space.
	const lineColor = theme.dark ? theme.colors.background : theme.colors.onBackground;
	const edgeColor = theme.dark ? theme.colors.onBackground : theme.colors.background;

	const buttonStyle = useMemo(
		() => ({ borderColor: lineColor, marginTop: 0, marginBottom: 0 }),
		[lineColor]
	);

	const renderButtonIcon = useCallback(
		({ color }: { color: string }) => (
			<ContrastIcon
				renderIcon={renderIcon}
				color={color}
				edgeColor={edgeColor}
			/>
		),
		[edgeColor]
	);

	const buttonProps = useMemo(
		() => ({
			style: buttonStyle,
			stylePressing: { backgroundColor: theme.colors.backdrop },
			size: buttonSize,
			icon: renderButtonIcon,
			mode: 'outlined' as const,
			iconColor: lineColor,
			accessibilityLabel: t('baseMap.layerAttributions'),
		}),
		[
			buttonStyle,
			renderButtonIcon,
			lineColor,
			theme,
			t,
		]
	);

	const InnerElement = useMemo(() => <Inner layerInfos={layerInfos} />, [layerInfos]);

	return (
		<View style={styles.button}>
			<View
				pointerEvents="none"
				style={[styles.edge, { borderColor: edgeColor }]}
			/>
			<InfoButton
				labelPattern={t('baseMap.layerAttributions')}
				headerPlural={true}
				backgroundBlur={true}
				Info={InnerElement}
				buttonProps={buttonProps}
			/>
		</View>
	);
};

const styles = StyleSheet.create({
	attributionSpacing: {
		marginBottom: 25,
	},
	// Needs a fixed size: InfoButton has `flex: 1` and would be stretched to the
	// height of all buttons in the corner.
	button: {
		width: outerSize + 2 * marginHorizontal,
		height: outerSize,
	},
	edge: {
		position: 'absolute',
		top: -1,
		left: marginHorizontal - 1,
		width: edgeSize,
		height: edgeSize,
		borderRadius: edgeSize / 2,
		borderWidth: 3,
	},
	componentWrapper: {
		marginStart: 10,
		marginTop: 10,
	},
});

export default MapLayersAttribution;
