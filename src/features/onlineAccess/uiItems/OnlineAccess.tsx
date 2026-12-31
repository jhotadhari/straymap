/**
 * External dependencies
 */
import { FC, useCallback } from 'react';
import { ScrollView, StyleSheet, View, ViewStyle } from 'react-native';
import { Divider, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

/**
 * Internal dependencies
 */
import ToggleRowControl from '../../../components/generic/controls/ToggleRowControl';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { featureRegistry } from '../../FeatureRegistry';
import { selectNeverGoOnline } from '../selectors';
import { setNeverGoOnline } from '../slice';
import type { OnlineAccessEntry } from '../types';

const Entry: FC<{ entry: OnlineAccessEntry }> = ({ entry }) => {
	const { t } = useTranslation();
	const theme = useTheme();

	return (
		<View style={styles.entry}>
			<Text style={theme.fonts.titleMedium}>{t(entry.purpose)}</Text>
			<Text>
				{t('onlineAccess.server') + ': ' + (entry.server ?? t('onlineAccess.serverYours'))}
				{entry.redirectsTo?.length
					? ` (${t('onlineAccess.passesOnTo')} ${entry.redirectsTo.join(', ')})`
					: ''}
			</Text>
			<Text>{t('onlineAccess.whenLabel') + ': ' + t(`onlineAccess.when.${entry.when}`)}</Text>
			<Text>
				{t('onlineAccess.sent') +
					': ' +
					t('onlineAccess.ipAddress') +
					', ' +
					t(entry.sends)}
			</Text>
		</View>
	);
};

const OnlineAccess: FC<{ style?: ViewStyle }> = ({ style }) => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();
	const neverGoOnline = useAppSelector(selectNeverGoOnline);
	const entries = featureRegistry.getOnlineAccess();

	const handleToggle = useCallback(
		() => dispatch(setNeverGoOnline(!neverGoOnline)),
		[dispatch, neverGoOnline]
	);

	return (
		<ScrollView style={style}>
			<View style={styles.container}>
				<Text>{t('onlineAccess.intro')}</Text>
				<ToggleRowControl
					label={t('onlineAccess.neverGoOnline')}
					value={neverGoOnline}
					onToggle={handleToggle}
					Info={t('onlineAccess.neverGoOnlineHint')}
				/>
				<Divider />
				{entries.map((entry) => (
					<Entry
						key={entry.key}
						entry={entry}
					/>
				))}
			</View>
		</ScrollView>
	);
};

const styles = StyleSheet.create({
	container: {
		paddingHorizontal: 16,
		paddingBottom: 24,
		gap: 16,
	},
	entry: { gap: 4 },
});

export default OnlineAccess;
