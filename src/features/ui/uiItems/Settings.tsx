/**
 * External dependencies
 */
import React, { FC, Fragment } from 'react';
import { ScrollView, StyleSheet, ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Divider } from 'react-native-paper';
/**
 * Internal dependencies
 */
import ListItem from '../../../components/generic/wrapper/ListItem';
import { featureRegistry } from '../../FeatureRegistry';
import { useAppDispatch } from '../../../store/hooks';
import { addUiItemKey } from '../slice';

/**
 * Settings pages are grouped for the dividers by their priority: a divider sits
 * wherever the block changes. The size of a block is what decides which pages
 * end up together, so it is also what `AppFeature.settingsPages` documents.
 */
export const DIVIDER_BLOCK_SIZE = 500;

const dividerBlock = (priority?: number) => Math.floor((priority ?? 0) / DIVIDER_BLOCK_SIZE);

const Settings: FC<{ style?: ViewStyle }> = ({ style }) => {
	const { t } = useTranslation();

	const dispatch = useAppDispatch();

	const settingsPages = featureRegistry.getSettingsPages();

	return (
		<ScrollView style={style}>
			{settingsPages.map((item, index) => {
				const prependDivider =
					index > 0 &&
					dividerBlock(item?.priority) > dividerBlock(settingsPages[index - 1]?.priority);

				return (
					<Fragment key={index}>
						{prependDivider && <Divider style={styles.divider} />}

						<ListItem
							title={t(item.uiItem.label)}
							icon={item.uiItem?.icon}
							onPress={() => dispatch(addUiItemKey(item.uiItemKey))}
						/>
					</Fragment>
				);
			})}
		</ScrollView>
	);
};

const styles = StyleSheet.create({
	divider: {
		marginVertical: 4,
	},
});

export default Settings;
