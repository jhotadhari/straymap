/**
 * External dependencies
 */
import { FC } from 'react';
import { ScrollView, StyleSheet, View, ViewStyle } from 'react-native';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { sprintf } from 'sprintf-js';

/**
 * Internal dependencies
 */
import SettingsSectionHeader from '../../../components/generic/primitives/SettingsSectionHeader';
import RadioListItem from '../../../components/generic/wrapper/RadioListItem';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import DemDownloadButton from '../../dem/components/DemDownloadButton';
import DemQueue from '../../dem/components/DemQueue';
import useInstalledTiles from '../../dem/useInstalledTiles';
import MapDownloadButtons from '../../baseMap/components/downloads/MapDownloadButtons';
import { selectAppDirs } from '../../dirs/selectors';
import DownloadStatus from '../components/DownloadStatus';
import useStartDownload from '../hooks/useStartDownload';
import { selectInstalled, selectItems, selectVolume } from '../selectors';
import { setVolume } from '../slice';
import { formatBytes, getVolumes, isSdCard } from '../storage';

const Downloads: FC<{ style?: ViewStyle }> = ({ style }) => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();
	const items = useAppSelector(selectItems);
	// Elevation tiles are only kept until the map knows about them.
	const installed = Object.values(useAppSelector(selectInstalled)).filter(
		({ job }) => job.category !== 'dem'
	);
	const tiles = useInstalledTiles();
	const volume = useAppSelector(selectVolume);
	const volumes = getVolumes(useAppSelector(selectAppDirs));
	const { start, startRequest, isStarting, dialog } = useStartDownload();
	const demItems = items.filter(({ job }) => job.category === 'dem');
	const otherItems = items.filter(({ job }) => job.category !== 'dem');

	return (
		<ScrollView
			style={style}
			contentContainerStyle={styles.content}
		>
			{dialog}

			<MapDownloadButtons />
			<DemDownloadButton />

			<SettingsSectionHeader title={t('downloads.queue')} />
			{!items.length && <Text>{t('downloads.queueEmpty')}</Text>}
			<DemQueue
				items={demItems}
				startRequest={startRequest}
				isStarting={isStarting}
			/>
			{otherItems.map((item) => (
				<View
					key={item.job.id}
					style={styles.entry}
				>
					<Text>{item.job.title}</Text>
					<DownloadStatus
						item={item}
						start={start}
					/>
				</View>
			))}

			<SettingsSectionHeader title={t('downloads.installed')} />
			{!installed.length && !tiles.count && <Text>{t('downloads.installedEmpty')}</Text>}
			{tiles.count > 0 && (
				<Text>{sprintf(t('dem.installed'), tiles.count, formatBytes(tiles.bytes))}</Text>
			)}
			{installed.map(({ job }) => (
				<Text key={job.id}>
					{sprintf(
						'%s · %s · %s',
						job.title,
						formatBytes(job.size),
						job.date.slice(0, 10)
					)}
				</Text>
			))}

			{volumes.length > 1 && (
				<>
					<SettingsSectionHeader title={t('downloads.storage')} />
					{volumes.map((option) => (
						<RadioListItem
							key={option}
							opt={{
								key: option,
								label: t(isSdCard(option) ? 'downloads.sdCard' : 'internal'),
							}}
							onPress={() => dispatch(setVolume(option))}
							labelExtractor={({ label }) => label}
							descExtractor={() => option}
							status={option === volume ? 'checked' : 'unchecked'}
						/>
					))}
				</>
			)}
		</ScrollView>
	);
};

const styles = StyleSheet.create({
	content: { paddingHorizontal: 23, paddingBottom: 32, gap: 8 },
	entry: { gap: 4, marginBottom: 8 },
});

export default Downloads;
