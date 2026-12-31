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
import { getNeededBytes } from '../downloads/tiles';
import { cancelDownloads, dropDownloads, getActiveIds } from '../../downloads/thunks';
import { recheckTiles } from '../recheck';
import type { DownloadItem } from '../../downloads/types';

const DemQueue: FC<{
	items: DownloadItem[];
	startRequest: (request: DownloadRequest, volume?: string) => void;
	/** A start is on its way. */
	isStarting?: boolean;
}> = ({ items, startRequest, isStarting = false }) => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();
	const buttonProps = useButtonProps({ disabled: isStarting });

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
				// Every tile unpacks to the same size, however small its zip is.
				neededBytes: getNeededBytes({
					missing: { tiles: jobs.map(({ id, size }) => ({ tile: id, size })) },
				}),
				recheck: async (volume) => {
					const { missing, present } = await recheckTiles(
						jobs,
						volume,
						dispatch(getActiveIds())
					);
					dispatch(dropDownloads(present.map(({ id }) => id)));
					return missing;
				},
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
						disabled={isStarting}
						onPress={resume}
					>
						{t('downloads.continue')}
					</ButtonHighlight>
				)}
				<ButtonHighlight
					{...buttonProps}
					disabled={isStarting}
					onPress={() => dispatch(cancelDownloads(items.map(({ job }) => job.id)))}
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
