/**
 * External dependencies
 */
import { FC, useState } from 'react';
import { ScrollView, StyleSheet, ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';

/**
 * Internal dependencies
 */
import SettingsSectionHeader from '../../../components/generic/primitives/SettingsSectionHeader';
import CenterControl from '../../appearance/components/controls/CenterControl';
import MapViewControls from '../../view3d/components/controls/MapViewControls';
import LayersControl from '../components/controls/layers/LayersControl';
import ProfilesControl from '../components/controls/profiles/ProfilesControl';
import BackgroundMemoryControl from '../components/controls/BackgroundMemoryControl';
import MapScalesControl from '../components/controls/MapScalesControl';
import MapsDrawerPanelSideControl from '../components/controls/MapsDrawerPanelSideControl';
import CacheManager from '../components/controls/CacheManager';
import ListItem from '../../../components/generic/wrapper/ListItem';
import { useAppDispatch } from '../../../store/hooks';
import { addUiItemKey } from '../../ui/slice';

const SettingsMaps: FC<{ style?: ViewStyle }> = ({ style }) => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();
	const [scrollEnabled, setScrollEnabled] = useState(true);

	return (
		<ScrollView
			scrollEnabled={scrollEnabled}
			style={style}
			contentContainerStyle={styles.content}
		>
			<SettingsSectionHeader
				title={t('baseMap.sections.layers')}
				style={styles.header}
				first={true}
			/>
			<LayersControl
				setScrollEnabled={setScrollEnabled}
				saveOnChange={false}
				saveOnUnmount={true}
			/>

			<ProfilesControl
				setScrollEnabled={setScrollEnabled}
				saveOnChange={false}
				saveOnUnmount={true}
			/>

			<SettingsSectionHeader
				title={t('baseMap.sections.view')}
				style={styles.header}
			/>
			<MapViewControls style={styles.controls} />
			<CenterControl />
			<MapScalesControl />

			<SettingsSectionHeader
				title={t('baseMap.sections.memory')}
				style={styles.header}
			/>
			<ListItem
				title={t('downloads.title')}
				icon="download"
				onPress={() => dispatch(addUiItemKey('downloads'))}
			/>
			<CacheManager />
			<BackgroundMemoryControl />

			<SettingsSectionHeader
				title={t('baseMap.sections.drawer')}
				style={styles.header}
			/>
			<MapsDrawerPanelSideControl />
		</ScrollView>
	);
};

// In line with the list items
const styles = StyleSheet.create({
	content: { paddingBottom: 32 },
	header: { marginHorizontal: 23 },
	controls: { marginHorizontal: 23, marginVertical: 8 },
});

export default SettingsMaps;
