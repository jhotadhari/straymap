/**
 * External dependencies
 */
import { useCallback, useContext, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { sprintf } from 'sprintf-js';

/**
 * Internal dependencies
 */
import ButtonHighlight from '../../../components/generic/primitives/ButtonHighlight';
import ModalWrapper from '../../../components/generic/wrapper/ModalWrapper';
import { ErrorToastContext } from '../../../components/ErrorToast/Context';
import { useButtonProps } from '../../../compose/useButtonProps';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import NativeDownloadModule from '../../../specs/NativeDownloadModule';
import { logError } from '../../../lib/utils';
import { selectAppDirs } from '../../dirs/selectors';
import { selectNeverGoOnline } from '../../onlineAccess/selectors';
import { DownloadPlan, planDownload } from '../plan';
import { selectVolume } from '../selectors';
import { setVolume } from '../slice';
import { formatBytes, getNeededBytes, getVolumes, isSdCard } from '../storage';
import { startDownloads } from '../thunks';
import type { DownloadJob } from '../types';

/** What is asked about: one download, or several as one. */
export interface DownloadRequest {
	jobs: DownloadJob[];
	title: string;
	/** Bytes to download. */
	size: number;
	/** Free space that it needs on the way. */
	neededBytes: number;
	/**
	 * Asked right before the download starts: what of the jobs still has to be
	 * downloaded to that storage. No second such start while it runs.
	 */
	recheck?: (volume: string) => Promise<DownloadJob[]>;
}

const toRequest = (job: DownloadJob): DownloadRequest => ({
	jobs: [job],
	title: job.title,
	size: job.size,
	neededBytes: getNeededBytes(job),
});

// Outside of the hook: a dialog can be closed and opened again while a start
// runs, and the Downloads page has its own.
let isExclusiveStart = false;
const listeners = new Set<() => void>();

const setExclusiveStart = (value: boolean) => {
	isExclusiveStart = value;
	listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
};

const getIsStarting = () => isExclusiveStart;

/**
 * Starts a download, after asking what has to be asked. `dialog` has to be
 * rendered.
 */
const useStartDownload = () => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();
	const { showError } = useContext(ErrorToastContext);
	const buttonProps = useButtonProps({});

	const appDirs = useAppSelector(selectAppDirs);
	const neverGoOnline = useAppSelector(selectNeverGoOnline);
	const chosenVolume = useAppSelector(selectVolume);

	const [question, setQuestion] = useState<{ request: DownloadRequest; plan: DownloadPlan }>();

	const isStarting = useSyncExternalStore(subscribe, getIsStarting);

	const run = useCallback(
		async (request: DownloadRequest, task: () => Promise<void>) => {
			const isExclusive = !!request.recheck;
			if (isExclusive) {
				if (isExclusiveStart) {
					return;
				}
				setExclusiveStart(true);
			}
			try {
				await task();
			} catch (err: any) {
				logError('useStartDownload', err);
				showError(sprintf(t('errorGeneric'), err?.message ?? String(err)));
			} finally {
				if (isExclusive) {
					setExclusiveStart(false);
				}
			}
		},
		[showError, t]
	);

	const queue = useCallback(
		async (request: DownloadRequest, volume: string) => {
			const jobs = request.recheck ? await request.recheck(volume) : request.jobs;
			if (jobs.length) {
				dispatch(startDownloads(jobs, volume));
			}
		},
		[dispatch]
	);

	const startRequest = useCallback(
		(request: DownloadRequest, volume?: string) => {
			run(request, async () => {
				const plan = await planDownload(request.neededBytes, {
					neverGoOnline,
					volumes: volume ? [volume] : getVolumes(appDirs),
					chosenVolume,
					getFreeBytes: NativeDownloadModule.getUsableSpace,
					isMetered: NativeDownloadModule.isNetworkMetered,
				});
				if (plan.type === 'start') {
					setQuestion(undefined);
					await queue(request, plan.volume);
				} else {
					setQuestion({ request, plan });
				}
			});
		},
		[
			neverGoOnline,
			appDirs,
			chosenVolume,
			run,
			queue,
		]
	);

	const start = useCallback(
		(job: DownloadJob, volume?: string) => startRequest(toRequest(job), volume),
		[startRequest]
	);

	const dismiss = useCallback(() => setQuestion(undefined), []);

	const chooseVolume = (volume: string) => {
		dispatch(setVolume(volume));
		setQuestion(undefined);
		startRequest(question!.request, volume);
	};

	const confirm = (volume: string) => {
		const { request } = question!;
		dismiss();
		run(request, () => queue(request, volume));
	};

	const dialog = question && (
		<ModalWrapper
			visible={true}
			onDismiss={dismiss}
			headerLabel={question.request.title}
		>
			<View style={styles.content}>
				{question.plan.type === 'blocked' && <Text>{t('downloads.blocked')}</Text>}

				{question.plan.type === 'chooseVolume' && (
					<>
						<Text>{t('downloads.chooseStorage')}</Text>
						{question.plan.volumes.map(({ volume, freeBytes }) => (
							<ButtonHighlight
								key={volume}
								{...buttonProps}
								onPress={() => chooseVolume(volume)}
							>
								{sprintf(
									t('downloads.storageFree'),
									t(isSdCard(volume) ? 'downloads.sdCard' : 'internal'),
									formatBytes(freeBytes)
								)}
							</ButtonHighlight>
						))}
					</>
				)}

				{question.plan.type === 'confirm' && (
					<>
						{question.plan.warnings.isMetered && (
							<Text>
								{sprintf(
									t('downloads.metered'),
									formatBytes(question.request.size)
								)}
							</Text>
						)}
						{question.plan.warnings.isSpaceShort && (
							<Text>
								{sprintf(
									t('downloads.spaceShort'),
									formatBytes(question.request.neededBytes),
									formatBytes(question.plan.freeBytes)
								)}
							</Text>
						)}
						<ButtonHighlight
							{...buttonProps}
							onPress={() => confirm((question.plan as { volume: string }).volume)}
						>
							{t('downloads.downloadAnyway')}
						</ButtonHighlight>
					</>
				)}
			</View>
		</ModalWrapper>
	);

	return { start, startRequest, isStarting, dialog };
};

const styles = StyleSheet.create({
	content: { gap: 16, marginVertical: 16 },
});

export default useStartDownload;
