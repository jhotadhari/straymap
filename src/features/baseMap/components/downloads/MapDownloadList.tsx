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
import useStartDownload from '../../../downloads/hooks/useStartDownload';
import { selectInstalled, selectItems } from '../../../downloads/selectors';
import { formatBytes, getVolumes } from '../../../downloads/storage';
import { selectNeverGoOnline } from '../../../onlineAccess/selectors';
import {
	CatalogEntry,
	fetchFiles,
	getEntries,
	getEntryState,
	searchEntries,
	shippedFiles,
} from '../../downloads/catalog';
import type { ListKey } from '../../downloads/files';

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
const Attribution: FC<{ list: ListKey }> = ({ list }) => {
	const { t } = useTranslation();

	return (
		<View>
			<Text>{t(`baseMap.downloads.attribution.${list === 'world' ? 'world' : 'oam'}`)}</Text>
			<HintLink
				label={t('baseMap.downloads.licence')}
				url={
					list === 'world'
						? 'https://www.openandromaps.org/en/downloads/general-maps'
						: 'https://www.openandromaps.org/en/new-licensing-model-for-openandromaps'
				}
			/>
			<HintLink
				label={t('baseMap.downloads.donate')}
				url="https://www.openandromaps.org/projektkosten"
			/>
		</View>
	);
};

const MapDownloadList: FC<{ list: ListKey }> = ({ list }) => {
	const { t } = useTranslation();
	const theme = useTheme();

	const appDirs = useAppSelector(selectAppDirs);
	const items = useAppSelector(selectItems);
	const installed = useAppSelector(selectInstalled);
	const neverGoOnline = useAppSelector(selectNeverGoOnline);
	const { start, dialog } = useStartDownload();

	const [search, setSearch] = useState('');
	const [files, setFiles] = useState(shippedFiles);

	// Opening the list is what asks the server.
	useEffect(() => {
		let isOpen = true;
		if (!neverGoOnline) {
			fetchFiles(list, fetchText).then((fetched) => isOpen && setFiles(fetched));
		}
		return () => {
			isOpen = false;
		};
	}, [list, neverGoOnline]);

	const { dirsInfo, refresh } = useDirsInfo({
		navDirs: (list === 'theme' ? appDirs.mapstyles : appDirs.mapfiles) ?? NO_DIRS,
		extensions: list === 'theme' ? THEME_EXTENSIONS : MAP_EXTENSIONS,
		recursive: true,
	});
	useEffect(() => refresh(), [refresh]);

	const existingPaths = useMemo(
		() =>
			Object.values(dirsInfo ?? {}).flatMap(
				(info) => info.navChildren?.map(({ name }) => name) ?? []
			),
		[dirsInfo]
	);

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
					onPress={() => start(job, volume)}
					accessibilityRole="button"
				>
					<View>
						<Text style={theme.fonts.bodyLarge}>{job.title}</Text>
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
				{item && (
					<DownloadStatus
						item={item}
						start={start}
					/>
				)}
			</View>
		);
	};

	return (
		<View style={styles.content}>
			{dialog}
			<Attribution list={list} />
			{neverGoOnline && <Text>{t('downloads.blocked')}</Text>}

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
