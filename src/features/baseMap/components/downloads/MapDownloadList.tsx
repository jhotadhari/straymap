/**
 * The maps, world maps or the theme that can be downloaded. Has its size and
 * date from the server, or else what ships with the app.
 */

/**
 * External dependencies
 */
import { FC, useEffect, useMemo, useState } from 'react';
import { StyleSheet, TouchableHighlight, View } from 'react-native';
import { List, Text, TextInput, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { sprintf } from 'sprintf-js';

/**
 * Internal dependencies
 */
import HintLink from '../../../../components/generic/primitives/HintLink';
import { useAppSelector } from '../../../../store/hooks';
import useDirsInfo from '../../../dirs/hooks/useDirsInfo';
import { selectAppDirs } from '../../../dirs/selectors';
import DownloadStatus from '../../../downloads/components/DownloadStatus';
import type { DownloadJob } from '../../../downloads/types';
import useStartDownload from '../../../downloads/hooks/useStartDownload';
import { selectInstalled, selectItems, selectVolume } from '../../../downloads/selectors';
import OwnFilesHint from '../../../downloads/components/OwnFilesHint';
import { formatBytes, getFolder, getVolumes } from '../../../downloads/storage';
import { selectNeverGoOnline } from '../../../onlineAccess/selectors';
import {
	CatalogEntry,
	fetchFiles,
	getEntries,
	getEntryState,
	getMapRequest,
	getThemeState,
	searchEntries,
	shippedFiles,
} from '../../downloads/catalog';
import type { ListKey } from '../../downloads/files';
import { ELEVATE, ThemeSource } from '../../downloads/themes';

const MAP_EXTENSIONS = ['map', 'mbtiles'];
const THEME_EXTENSIONS = ['xml'];
const NO_DIRS: `/${string}`[] = [];

const fetchText = async (url: string) => {
	const response = await fetch(url, { headers: { 'User-Agent': 'Straymap' } });
	if (!response.ok) {
		throw new Error(`${response.status} ${url}`);
	}
	return response.text();
};

/** Who made the files, under which licence, and how to support them. */
const Attribution: FC<{ list: 'maps' | 'world' }> = ({ list }) => {
	const { t } = useTranslation();

	return (
		<View>
			<Text>{t(`baseMap.downloads.attribution.${list === 'world' ? 'world' : 'oam'}`)}</Text>
			<HintLink
				label={t('baseMap.downloads.licence')}
				url={
					list === 'world'
						? 'https://www.openandromaps.org/en/downloads/general-maps'
						: ELEVATE.licenceUrl
				}
			/>
			<HintLink
				label={t('baseMap.downloads.donate')}
				url={ELEVATE.linkUrl}
			/>
		</View>
	);
};

const ThemeAttribution: FC<{ theme: ThemeSource }> = ({ theme }) => {
	const { t } = useTranslation();

	return (
		<View>
			<Text>{sprintf('%s · %s', theme.author, theme.licence)}</Text>
			{theme.basedOn && <Text>{sprintf(t('baseMap.downloads.basedOn'), theme.basedOn)}</Text>}
			<HintLink
				label={t('baseMap.downloads.licence')}
				url={theme.licenceUrl}
			/>
			<HintLink
				label={t('baseMap.downloads.support')}
				url={theme.linkUrl}
			/>
		</View>
	);
};

const MapDownloadList: FC<{
	list: ListKey;
	/** Maps bring the Elevate theme along, if it isn't there yet. */
	withTheme?: boolean;
}> = ({ list, withTheme = false }) => {
	const { t } = useTranslation();
	const theme = useTheme();

	const appDirs = useAppSelector(selectAppDirs);
	const items = useAppSelector(selectItems);
	const installed = useAppSelector(selectInstalled);
	const neverGoOnline = useAppSelector(selectNeverGoOnline);
	const chosenVolume = useAppSelector(selectVolume);
	const { start, startRequest, dialog } = useStartDownload();

	const [search, setSearch] = useState('');
	const [files, setFiles] = useState(shippedFiles);

	// Opening the list is what asks the server.
	useEffect(() => {
		let isOpen = true;
		if (!neverGoOnline) {
			(async () => {
				// Not once the list is closed, or "Never go online" is switched
				// on, which ends this effect too.
				const mayFetch = () => isOpen;
				let fetched = await fetchFiles(list, fetchText, mayFetch);
				// For its date, which tells later whether there is a newer one.
				if (withTheme) {
					const { theme: themeFiles } = await fetchFiles('theme', fetchText, mayFetch);
					fetched = { ...fetched, theme: themeFiles! };
				}
				if (isOpen) {
					setFiles(fetched);
				}
			})();
		}
		return () => {
			isOpen = false;
		};
	}, [
		list,
		withTheme,
		neverGoOnline,
	]);

	const { dirsInfo, refresh } = useDirsInfo({
		navDirs: (list === 'theme' ? appDirs.mapstyles : appDirs.mapfiles) ?? NO_DIRS,
		extensions: list === 'theme' ? THEME_EXTENSIONS : MAP_EXTENSIONS,
		recursive: true,
	});
	useEffect(() => refresh(), [refresh]);

	const { dirsInfo: styleDirs, refresh: refreshStyles } = useDirsInfo({
		navDirs: (withTheme ? appDirs.mapstyles : undefined) ?? NO_DIRS,
		extensions: THEME_EXTENSIONS,
		recursive: true,
	});
	useEffect(() => refreshStyles(), [refreshStyles]);

	const existingPaths = useMemo(
		() =>
			Object.values(dirsInfo ?? {}).flatMap(
				(info) => info.navChildren?.map(({ name }) => name) ?? []
			),
		[dirsInfo]
	);

	const themeEntry = useMemo(
		() => (withTheme ? getEntries('theme', files, [ELEVATE])[0] : undefined),
		[withTheme, files]
	);
	const startMap = (job: DownloadJob, volume?: string) => {
		if (!themeEntry) {
			start(job, volume);
			return;
		}
		const themeState = getThemeState(themeEntry, {
			item: items.find((other) => other.job.id === themeEntry.job.id),
			record: installed[themeEntry.job.id],
			existingPaths: Object.values(styleDirs ?? {}).flatMap(
				(info) => info.navChildren?.map(({ name }) => name) ?? []
			),
		});
		startRequest(getMapRequest(job, themeEntry, themeState), volume);
	};

	const entries = useMemo(() => getEntries(list, files), [list, files]);
	const found = useMemo(() => searchEntries(entries, search), [entries, search]);
	const groups = useMemo(() => [...new Set(found.map(({ group }) => group))], [found]);

	const renderEntry = (entry: CatalogEntry) => {
		const { job } = entry;
		const item = items.find((other) => other.job.id === job.id);
		const record = installed[job.id];
		const state = getEntryState(entry, { item, record, existingPaths });
		// A newer version goes to the storage that has the old one.
		const volume =
			state === 'newer'
				? getVolumes(appDirs).find((v) => record!.paths[0]?.startsWith(v + '/'))
				: undefined;

		return (
			<View
				key={job.id}
				style={styles.entry}
			>
				<TouchableHighlight
					underlayColor={theme.colors.elevation.level3}
					disabled={state === 'installed' || state === 'downloading'}
					onPress={() => startMap(job, volume)}
					accessibilityRole="button"
				>
					<View>
						<Text style={theme.fonts.bodyLarge}>
							{entry.zoom
								? sprintf(
										t(
											`baseMap.downloads.${entry.zoom.isSmall ? 'worldSmall' : 'world'}`
										),
										entry.zoom.from,
										entry.zoom.to
									)
								: job.title}
						</Text>
						<Text style={{ color: theme.colors.onSurfaceVariant }}>
							{sprintf(
								'%s · %s · %s',
								formatBytes(job.size),
								job.date.slice(0, 10),
								t(`baseMap.downloads.state.${state}`)
							)}
						</Text>
					</View>
				</TouchableHighlight>
				{entry.theme && <ThemeAttribution theme={entry.theme} />}
				{item && (
					<DownloadStatus
						item={item}
						start={list === 'maps' ? startMap : start}
					/>
				)}
			</View>
		);
	};

	return (
		<View style={styles.content}>
			{dialog}
			{list !== 'theme' && <Attribution list={list} />}
			{neverGoOnline && <Text>{t('downloads.blocked')}</Text>}
			<OwnFilesHint
				folder={getFolder(
					getVolumes(appDirs),
					list === 'theme' ? 'mapstyles' : 'mapfiles',
					chosenVolume
				)}
				text="downloads.ownFiles"
			/>

			{list === 'maps' && (
				<TextInput
					dense={true}
					label={t('baseMap.downloads.search')}
					value={search}
					onChangeText={setSearch}
				/>
			)}

			{list === 'maps' && !search.trim()
				? groups.map((group) => (
						<List.Accordion
							key={group}
							title={t(`baseMap.downloads.group.${group}`)}
						>
							{found.filter((entry) => entry.group === group).map(renderEntry)}
						</List.Accordion>
					))
				: found.map(renderEntry)}
		</View>
	);
};

const styles = StyleSheet.create({
	content: { gap: 12, marginVertical: 8 },
	entry: { gap: 4, paddingVertical: 6 },
});

export default MapDownloadList;
