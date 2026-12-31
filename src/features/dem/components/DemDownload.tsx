/**
 * Choose an area, see what is there and what is missing, and download it.
 */

/**
 * External dependencies
 */
import { FC, useContext, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { sprintf } from 'sprintf-js';
import { computeViewportBbox } from 'react-native-mapsforge-vtm';

/**
 * Internal dependencies
 */
import HintLink from '../../../components/generic/primitives/HintLink';
import RadioListItem from '../../../components/generic/wrapper/RadioListItem';
import LoadingIndicator from '../../../components/generic/primitives/LoadingIndicator';
import { MapContext } from '../../../Context';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { FsModule } from '../../../nativeModules';
import { logError } from '../../../lib/utils';
import { selectHgtDirPath } from '../../baseMap/selectors';
import useDirsInfo from '../../dirs/hooks/useDirsInfo';
import { selectAppDirs } from '../../dirs/selectors';
import useStartDownload from '../../downloads/hooks/useStartDownload';
import OwnFilesHint from '../../downloads/components/OwnFilesHint';
import { getFolder, getVolumes, isSdCard } from '../../downloads/storage';
import { selectVolume } from '../../downloads/selectors';
import { setVolume } from '../../downloads/slice';
import { selectNeverGoOnline } from '../../onlineAccess/selectors';
import { getTileJob, getTileSizes } from '../downloads/catalog';
import { canReadMapBounds, getMapBounds } from '../downloads/mapBounds';
import DemPlanSummary from './DemPlanSummary';
import { planForArea, Status } from '../downloads/areaPlan';
import { holdTileFiles, readTileFiles } from '../tileFiles';
import { getDemTarget } from '../downloads/target';
import { recheckTiles } from '../recheck';
import { dropDownloads, getActiveIds } from '../../downloads/thunks';
import { AreaPlan, Bbox, getNeededBytes, withoutPresent } from '../downloads/tiles';

const MAP_EXTENSIONS = ['map'];
const NO_DIRS: `/${string}`[] = [];

type Choice = 'map' | 'allMaps' | 'visible';

const DemDownload: FC = () => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();
	const appDirs = useAppSelector(selectAppDirs);
	const hgtDirPath = useAppSelector(selectHgtDirPath);
	const neverGoOnline = useAppSelector(selectNeverGoOnline);
	const { currentMapEventRef } = useContext(MapContext);
	const { startRequest, isStarting, dialog } = useStartDownload();

	const [choice, setChoice] = useState<Choice>();
	const [mapFile, setMapFile] = useState<string>();
	const [plan, setPlan] = useState<AreaPlan | 'loading' | 'noArea'>();
	const [status, setStatus] = useState<Status>();
	const revision = useAppSelector((state) => state.dem.revision);

	const chosenVolume = useAppSelector(selectVolume);
	const volumes = useMemo(() => getVolumes(appDirs), [appDirs]);
	const target = useMemo(
		() => getDemTarget(volumes, hgtDirPath, chosenVolume),
		[
			volumes,
			hgtDirPath,
			chosenVolume,
		]
	);

	const { dirsInfo: mapDirs } = useDirsInfo({
		navDirs: appDirs.mapfiles ?? NO_DIRS,
		extensions: MAP_EXTENSIONS,
		recursive: true,
	});
	const mapFiles = useMemo(
		() =>
			Object.values(mapDirs ?? {}).flatMap(
				(info) => info.navChildren?.map(({ name }) => name) ?? []
			),
		[mapDirs]
	);

	const areaFiles = choice === 'allMaps' ? mapFiles : mapFile ? [mapFile] : [];
	const areaKey = choice === 'visible' ? 'visible' : areaFiles.join('\n');

	useEffect(() => holdTileFiles(), []);

	useEffect(() => {
		setStatus(undefined);
		// What is there depends on the storage.
		if (!choice || !areaKey || !target.volume) {
			setPlan(undefined);
			return;
		}
		let isCurrent = true;
		let interval: ReturnType<typeof setInterval> | undefined;
		setPlan('loading');
		const getVisibleArea = (): Bbox[] => {
			const event = currentMapEventRef.current;
			const bbox =
				event?.center && event.zoomLevel && event.viewportWidth && event.viewportHeight
					? computeViewportBbox(
							event.center as [number, number],
							event.zoomLevel,
							event.viewportWidth,
							event.viewportHeight,
							event.bearing ?? 0,
							event.tilt ?? 0
						)
					: null;
			return bbox ? [bbox] : [];
		};
		planForArea({
			getAreas: async (onProgress) =>
				choice === 'visible'
					? getVisibleArea()
					: getMapBounds(areaKey.split('\n'), onProgress, () => isCurrent),
			listFiles: async (onFound) => {
				// The native side counts while it reads.
				interval = setInterval(() => {
					FsModule.getListedCount()
						.then(onFound)
						.catch(() => {});
				}, 300);
				try {
					return await readTileFiles(target.dirs, revision);
				} finally {
					clearInterval(interval);
				}
			},
			sizes: getTileSizes(),
			onStatus: setStatus,
			isCurrent: () => isCurrent,
		})
			.then((result) => {
				if (isCurrent && result) {
					setPlan(result);
				}
			})
			.catch((err) => {
				logError('DemDownload', err);
				if (isCurrent) {
					setPlan('noArea');
				}
			});
		return () => {
			isCurrent = false;
			clearInterval(interval);
		};
	}, [
		choice,
		areaKey,
		target,
		revision,
		currentMapEventRef,
	]);

	const choices: Choice[] = canReadMapBounds()
		? [
				'map',
				'allMaps',
				'visible',
			]
		: ['visible'];

	const download = () => {
		const areaPlan = plan as AreaPlan;
		startRequest(
			{
				jobs: areaPlan.missing.tiles.map(getTileJob),
				title: t('dem.title'),
				size: areaPlan.missing.bytes,
				neededBytes: getNeededBytes(areaPlan),
				recheck: async (volume) => {
					const jobs = areaPlan.missing.tiles.map(getTileJob);
					const { missing, present } = await recheckTiles(
						jobs,
						volume,
						dispatch(getActiveIds())
					);
					dispatch(dropDownloads(present.map(({ id }) => id)));
					// Unless another area was chosen meanwhile.
					setPlan((current) =>
						current === areaPlan ? withoutPresent(areaPlan, present) : current
					);
					return missing;
				},
			},
			target.volume
		);
	};

	return (
		<View style={styles.content}>
			{dialog}

			<View>
				<Text>{t('dem.attribution')}</Text>
				<HintLink
					label="viewfinderpanoramas.org"
					url="https://viewfinderpanoramas.org/"
				/>
				<HintLink
					label={t('dem.credits')}
					url="https://download.mapsforge.org/maps/dem/attribution.html"
				/>
			</View>

			{neverGoOnline && <Text>{t('downloads.blocked')}</Text>}
			{/* The folder that is searched for tiles. */}
			<OwnFilesHint
				folder={target.dirs[0] ?? getFolder(volumes, 'dem')}
				text="dem.ownFiles"
			/>
			{target.isChosenUnusable && <Text>{t('dem.chosenUnusable')}</Text>}

			{!target.volume && (
				<View>
					<Text>{t('downloads.chooseStorage')}</Text>
					{volumes.map((volume) => (
						<RadioListItem
							key={volume}
							opt={{
								key: volume,
								label: t(isSdCard(volume) ? 'downloads.sdCard' : 'internal'),
							}}
							onPress={() => dispatch(setVolume(volume))}
							labelExtractor={({ label }) => label}
							status="unchecked"
						/>
					))}
				</View>
			)}

			<View>
				{choices.map((option) => (
					<RadioListItem
						key={option}
						opt={{ key: option, label: t(`dem.area.${option}`) }}
						onPress={() => setChoice(option)}
						labelExtractor={({ label }) => label}
						status={option === choice ? 'checked' : 'unchecked'}
					/>
				))}
			</View>

			{choice === 'map' && (
				<View>
					{!mapFiles.length && <Text>{t('dem.noMaps')}</Text>}
					{mapFiles.map((file) => (
						<RadioListItem
							key={file}
							opt={{ key: file, label: file.split('/').pop()! }}
							onPress={() => setMapFile(file)}
							labelExtractor={({ label }) => label}
							status={file === mapFile ? 'checked' : 'unchecked'}
						/>
					))}
				</View>
			)}

			{plan === 'loading' && (
				<View style={styles.content}>
					<LoadingIndicator />
					{status?.step === 'maps' && (
						<Text>{sprintf(t('dem.status.maps'), status.done, status.total)}</Text>
					)}
					{status?.step === 'files' && (
						<Text>{sprintf(t('dem.status.files'), status.found)}</Text>
					)}
					{status?.step === 'compare' && <Text>{t('dem.status.compare')}</Text>}
				</View>
			)}
			{plan === 'noArea' && <Text>{t('dem.noArea')}</Text>}
			{plan && typeof plan === 'object' && (
				<DemPlanSummary
					plan={plan}
					isVisibleArea={choice === 'visible'}
					isBusy={isStarting}
					onDownload={download}
				/>
			)}
		</View>
	);
};

const styles = StyleSheet.create({
	content: { gap: 12, marginVertical: 8 },
});

export default DemDownload;
