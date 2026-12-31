/**
 * External dependencies
 */
import { FC, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { sprintf } from 'sprintf-js';

/**
 * Internal dependencies
 */
import ButtonHighlight from '../../../components/generic/primitives/ButtonHighlight';
import { useButtonProps } from '../../../compose/useButtonProps';
import { useAppDispatch } from '../../../store/hooks';
import NativeDownloadModule from '../../../specs/NativeDownloadModule';
import { formatBytes } from '../storage';
import { cancelDownloads } from '../thunks';
import type { DownloadItem, DownloadJob } from '../types';

/** Bytes of the running step, read every second while this is shown. */
const useProgress = (id: string, isActive: boolean) => {
	const [progress, setProgress] = useState<{ done: number; total: number }>();

	useEffect(() => {
		setProgress(undefined);
		if (!isActive) {
			return;
		}
		const interval = setInterval(() => {
			NativeDownloadModule.getProgress(id)
				.then((value) => setProgress((value as typeof progress) ?? undefined))
				.catch(() => {});
		}, 1000);
		return () => clearInterval(interval);
	}, [id, isActive]);

	return progress;
};

/** State of a download in the queue, with what can be done about it. */
const DownloadStatus: FC<{
	item: DownloadItem;
	start: (job: DownloadJob, volume?: string) => void;
}> = ({ item, start }) => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();
	const buttonProps = useButtonProps({});

	const { job, status, error, volume } = item;
	const isStopped = status === 'interrupted' || status === 'failed';
	const progress = useProgress(job.id, status === 'downloading' || status === 'unpacking');

	return (
		<View style={styles.wrapper}>
			<Text>
				{t(`downloads.status.${status}`)}
				{progress
					? ' ' +
						(progress.total > 0
							? sprintf(
									'%s / %s',
									formatBytes(progress.done),
									formatBytes(progress.total)
								)
							: formatBytes(progress.done))
					: ''}
			</Text>
			{error && error !== 'CANCELLED' && <Text>{t(`downloads.error.${error}`)}</Text>}
			<View style={styles.buttons}>
				{isStopped && (
					<ButtonHighlight
						{...buttonProps}
						onPress={() => start(job, volume)}
					>
						{t('downloads.continue')}
					</ButtonHighlight>
				)}
				<ButtonHighlight
					{...buttonProps}
					onPress={() => dispatch(cancelDownloads([job.id]))}
				>
					{t('cancel')}
				</ButtonHighlight>
			</View>
		</View>
	);
};

const styles = StyleSheet.create({
	wrapper: { gap: 4 },
	buttons: { flexDirection: 'row', gap: 8 },
});

export default DownloadStatus;
