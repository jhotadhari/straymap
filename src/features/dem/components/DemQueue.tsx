/**
 * The elevation tiles in the queue, as one entry: an area can have hundreds.
 */

/**
 * External dependencies
 */
import { FC } from 'react';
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
import type { DownloadRequest } from '../../downloads/hooks/useStartDownload';
import { getNeededBytes } from '../../downloads/storage';
import { cancelDownload } from '../../downloads/thunks';
import type { DownloadItem } from '../../downloads/types';

const DemQueue: FC<{
	items: DownloadItem[];
	startRequest: (request: DownloadRequest, volume?: string) => void;
}> = ({ items, startRequest }) => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();
	const buttonProps = useButtonProps({});

	if (!items.length) {
		return null;
	}

	const stopped = items.filter(({ status }) => status === 'interrupted' || status === 'failed');
	const error = stopped.find((item) => item.error && item.error !== 'CANCELLED')?.error;

	const resume = () => {
		const jobs = stopped.map(({ job }) => job);
		startRequest(
			{
				jobs,
				title: t('dem.title'),
				size: jobs.reduce((sum, { size }) => sum + size, 0),
				neededBytes: jobs.reduce((sum, job) => sum + getNeededBytes(job), 0),
			},
			stopped[0]!.volume
		);
	};

	return (
		<View style={styles.wrapper}>
			<Text>{sprintf(t('dem.queue'), items.length, stopped.length)}</Text>
			{error && <Text>{t(`downloads.error.${error}`)}</Text>}
			<View style={styles.buttons}>
				{stopped.length > 0 && (
					<ButtonHighlight
						{...buttonProps}
						onPress={resume}
					>
						{t('downloads.continue')}
					</ButtonHighlight>
				)}
				<ButtonHighlight
					{...buttonProps}
					onPress={() => items.forEach(({ job }) => dispatch(cancelDownload(job.id)))}
				>
					{t('cancel')}
				</ButtonHighlight>
			</View>
		</View>
	);
};

const styles = StyleSheet.create({
	wrapper: { gap: 4, marginBottom: 8 },
	buttons: { flexDirection: 'row', gap: 8 },
});

export default DemQueue;
