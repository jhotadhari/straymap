/**
 * The tiles of an area that are there and that are missing, and the button to
 * download them.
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
import { formatBytes } from '../../downloads/storage';
import { AreaPlan, isTooLarge } from '../downloads/tiles';

const DemPlanSummary: FC<{
	plan: AreaPlan;
	/** Says what to do when it is too large. */
	isVisibleArea: boolean;
	/** A start is on its way. */
	isBusy?: boolean;
	onDownload: () => void;
}> = ({ plan, isVisibleArea, isBusy = false, onDownload }) => {
	const { t } = useTranslation();
	const tooLarge = isTooLarge(plan);
	const buttonProps = useButtonProps({ disabled: tooLarge || isBusy });

	return (
		<View style={styles.content}>
			<Text>
				{sprintf(
					t('dem.present'),
					plan.present.tiles.length,
					formatBytes(plan.present.bytes)
				)}
			</Text>
			<Text>
				{sprintf(
					t('dem.missing'),
					plan.missing.tiles.length,
					formatBytes(plan.missing.bytes)
				)}
			</Text>
			{tooLarge && (
				<Text>{t(isVisibleArea ? 'dem.tooLargeVisible' : 'dem.tooLargeMaps')}</Text>
			)}
			{plan.missing.tiles.length > 0 && (
				<ButtonHighlight
					{...buttonProps}
					icon="download"
					disabled={tooLarge || isBusy}
					onPress={onDownload}
				>
					{t('dem.download')}
				</ButtonHighlight>
			)}
		</View>
	);
};

const styles = StyleSheet.create({
	content: { gap: 12 },
});

export default DemPlanSummary;
