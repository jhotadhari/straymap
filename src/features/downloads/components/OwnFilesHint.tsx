/**
 * Files don't have to be downloaded here: says where to put them.
 */

/**
 * External dependencies
 */
import { FC } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

const OwnFilesHint: FC<{
	folder: string | undefined;
	/** i18n key of the sentence before the folder. */
	text: string;
}> = ({ folder, text }) => {
	const { t } = useTranslation();

	return folder ? (
		<View style={styles.wrapper}>
			<Text>{t(text)}</Text>
			<Text selectable={true}>{folder}</Text>
		</View>
	) : null;
};

const styles = StyleSheet.create({
	wrapper: { gap: 4 },
});

export default OwnFilesHint;
