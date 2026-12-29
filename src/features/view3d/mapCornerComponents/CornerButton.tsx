/**
 * External dependencies
 */
import React, { FC, ReactNode, useMemo } from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { useTheme } from 'react-native-paper';

const SIZE = 40;

/** Round button in the corner of the map. */
const CornerButton: FC<{
	children: ReactNode;
	onPress: () => void;
	isSelected?: boolean;
	accessibilityLabel: string;
}> = ({ children, onPress, isSelected = false, accessibilityLabel }) => {
	const theme = useTheme();

	const style = useMemo(
		() => [
			styles.button,
			{
				backgroundColor: isSelected ? theme.colors.primary : theme.colors.surface,
				borderColor: theme.colors.outline,
			},
		],
		[isSelected, theme]
	);

	return (
		<TouchableOpacity
			style={style}
			onPress={onPress}
			activeOpacity={0.6}
			accessibilityRole="button"
			accessibilityLabel={accessibilityLabel}
			accessibilityState={{ selected: isSelected }}
		>
			{children}
		</TouchableOpacity>
	);
};

const styles = StyleSheet.create({
	button: {
		width: SIZE,
		height: SIZE,
		borderRadius: SIZE / 2,
		borderWidth: 1,
		justifyContent: 'center',
		alignItems: 'center',
	},
});

export default CornerButton;
