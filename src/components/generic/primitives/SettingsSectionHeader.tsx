/**
 * External dependencies
 */
import { FC } from 'react';
import { StyleSheet, TextStyle } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

/**
 * Uppercase, muted section heading rendered above each settings group —
 * the flat list equivalent of the Material 3 grouped-list look.
 */
const SettingsSectionHeader: FC<{ title: string; first?: boolean; style?: TextStyle }> = ({
	title,
	first,
	style,
}) => {
	const theme = useTheme();

	return (
		<Text
			accessibilityRole="header"
			style={[
				styles.header,
				first && styles.first,
				{ color: theme.colors.onSurfaceVariant },
				style,
			]}
		>
			{title}
		</Text>
	);
};

const styles = StyleSheet.create({
	header: {
		fontSize: 12,
		fontWeight: '600',
		letterSpacing: 1,
		textTransform: 'uppercase',
		marginTop: 24,
		marginBottom: 8,
	},
	first: {
		marginTop: 8,
	},
});

export default SettingsSectionHeader;
