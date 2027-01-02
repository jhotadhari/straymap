/**
 * External dependencies
 */
import { FC } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

/**
 * Section heading rendered above each settings group, larger than the
 * labels of the rows below it. A line separates it from the group before.
 */
const SettingsSectionHeader: FC<{ title: string; first?: boolean; style?: ViewStyle }> = ({
	title,
	first,
	style,
}) => {
	const theme = useTheme();

	return (
		<View
			style={[
				styles.header,
				first ? styles.first : { borderTopColor: theme.colors.outline },
				style,
			]}
		>
			<Text
				variant="titleMedium"
				accessibilityRole="header"
				style={styles.title}
			>
				{title}
			</Text>
		</View>
	);
};

const styles = StyleSheet.create({
	header: {
		marginTop: 24,
		marginBottom: 8,
		paddingTop: 20,
		borderTopWidth: 1,
	},
	first: {
		marginTop: 8,
		paddingTop: 0,
		borderTopWidth: 0,
	},
	title: {
		fontSize: 20,
		lineHeight: 28,
		fontWeight: 'bold',
	},
});

export default SettingsSectionHeader;
