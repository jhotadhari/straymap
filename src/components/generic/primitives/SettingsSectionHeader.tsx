/**
 * External dependencies
 */
import { FC } from 'react';
import { StyleSheet, TextStyle } from 'react-native';
import { Text } from 'react-native-paper';

/**
 * Section heading rendered above each settings group, larger than the
 * labels of the rows below it.
 */
const SettingsSectionHeader: FC<{ title: string; first?: boolean; style?: TextStyle }> = ({
	title,
	first,
	style,
}) => (
	<Text
		variant="titleMedium"
		accessibilityRole="header"
		style={[
			styles.header,
			first && styles.first,
			style,
		]}
	>
		{title}
	</Text>
);

const styles = StyleSheet.create({
	header: {
		marginTop: 24,
		marginBottom: 8,
	},
	first: {
		marginTop: 8,
	},
});

export default SettingsSectionHeader;
