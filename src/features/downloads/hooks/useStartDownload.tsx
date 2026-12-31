/**
 * External dependencies
 */
import { useCallback, useContext, useState } from 'react';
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
import { startDownload } from '../thunks';
import type { DownloadJob } from '../types';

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

	const [question, setQuestion] = useState<{ job: DownloadJob; plan: DownloadPlan }>();

	const start = useCallback(
		(job: DownloadJob, volume?: string) => {
			planDownload(job, {
				neverGoOnline,
				volumes: volume ? [volume] : getVolumes(appDirs),
				chosenVolume,
				getFreeBytes: NativeDownloadModule.getUsableSpace,
				isMetered: NativeDownloadModule.isNetworkMetered,
			})
				.then((plan) => {
					if (plan.type === 'start') {
						dispatch(startDownload(job, plan.volume));
						setQuestion(undefined);
					} else {
						setQuestion({ job, plan });
					}
				})
				.catch((err) => {
					logError('useStartDownload', err);
					showError(sprintf(t('errorGeneric'), err?.message ?? String(err)));
				});
		},
		[
			neverGoOnline,
			appDirs,
			chosenVolume,
			dispatch,
			showError,
			t,
		]
	);

	const dismiss = useCallback(() => setQuestion(undefined), []);

	const chooseVolume = (volume: string) => {
		dispatch(setVolume(volume));
		setQuestion(undefined);
		start(question!.job, volume);
	};

	const confirm = (volume: string) => {
		dispatch(startDownload(question!.job, volume));
		dismiss();
	};

	const dialog = question && (
		<ModalWrapper
			visible={true}
			onDismiss={dismiss}
			headerLabel={question.job.title}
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
								{sprintf(t('downloads.metered'), formatBytes(question.job.size))}
							</Text>
						)}
						{question.plan.warnings.isSpaceShort && (
							<Text>
								{sprintf(
									t('downloads.spaceShort'),
									formatBytes(getNeededBytes(question.job)),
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

	return { start, dialog };
};

const styles = StyleSheet.create({
	content: { gap: 16, marginVertical: 16 },
});

export default useStartDownload;
