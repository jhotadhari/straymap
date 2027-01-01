/**
 * External dependencies
 */
import { useMemo } from 'react';
import { useTheme } from 'react-native-paper';

/**
 * Theme override for Paper's SegmentedButtons: the selected segment in the
 * primary container colours.
 */
export const useSegmentedButtonsTheme = () => {
	const theme = useTheme();

	return useMemo(
		() => ({
			colors: {
				secondaryContainer: theme.colors.primaryContainer,
				textColor: theme.colors.onPrimaryContainer,
			},
		}),
		[theme.colors.primaryContainer, theme.colors.onPrimaryContainer]
	);
};
