/**
 * External dependencies
 */
import { FC, useCallback, useMemo, useState } from 'react';
import { StyleSheet, TouchableHighlight, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import LucideIcons from '@react-native-vector-icons/lucide/static';

/**
 * Internal dependencies
 */
import HintLink from '../../../components/generic/primitives/HintLink';
import ModalWrapper from '../../../components/generic/wrapper/ModalWrapper';
import { useAppSelector } from '../../../store/hooks';
import { selectLayerInfos, selectLayers } from '../selectors';
import { hasWorldMap } from '../worldMap';
import { selectNeverGoOnline } from '../../onlineAccess/selectors';
import { sourceOptions } from './controls/layers/LayerControlOnlineRasterXYZ';

const worldUrls = sourceOptions.flatMap(({ url }) => (url ? [url] : []));

/** Says that no layer covers the whole world. Nothing if one does or might. */
const WorldMapHint: FC = () => {
	const { t } = useTranslation();
	const theme = useTheme();

	const layers = useAppSelector((state) => selectLayers(state, { temp: true }));
	const layerInfos = useAppSelector(selectLayerInfos);
	const neverGoOnline = useAppSelector(selectNeverGoOnline);
	const isMissing = useMemo(() => {
		// Online maps are not drawn then.
		const drawn = neverGoOnline
			? layers.filter(({ type }) => type !== 'online-raster-xyz')
			: layers;
		return hasWorldMap(drawn, layerInfos, worldUrls) === false;
	}, [layers, layerInfos, neverGoOnline]);

	const [isModalVisible, setIsModalVisible] = useState(false);
	const handleOpen = useCallback(() => setIsModalVisible(true), []);
	const handleClose = useCallback(() => setIsModalVisible(false), []);

	if (!isMissing) {
		return null;
	}

	return (
		<View>
			{isModalVisible && (
				<ModalWrapper
					visible={isModalVisible}
					onDismiss={handleClose}
					headerLabel={t('baseMap.worldMap.title')}
				>
					<View style={styles.info}>
						<Text>{t('baseMap.worldMap.info')}</Text>
						<Text style={theme.fonts.bodyLarge}>{t('downloads') + ':'}</Text>
						<HintLink
							label={t('baseMap.link.openandromapsDownloadsRaster')}
							url={'https://www.openandromaps.org/en/downloads/general-maps'}
						/>
					</View>
				</ModalWrapper>
			)}

			<TouchableHighlight
				underlayColor={theme.colors.elevation.level3}
				onPress={handleOpen}
				style={{ borderRadius: theme.roundness }}
				accessibilityRole="button"
			>
				<View style={styles.row}>
					<LucideIcons
						size={20}
						color={theme.colors.error}
						name="triangle-alert"
					/>
					<Text style={styles.text}>{t('baseMap.worldMap.missing')}</Text>
				</View>
			</TouchableHighlight>
		</View>
	);
};

const styles = StyleSheet.create({
	info: { marginVertical: 20, gap: 20 },
	row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
	text: { flex: 1, textDecorationLine: 'underline' },
});

export default WorldMapHint;
