/**
 * External dependencies
 */
import { useMemo } from 'react';
import { useTheme } from 'react-native-paper';

/**
 * Theme override for Paper's TextInput: small body text in Android's
 * sans-serif instead of the default bodyLarge.
 */
export const useTextInputTheme = () => {
	const theme = useTheme();

	return useMemo(
		() => ({
			fonts: {
				bodyLarge: {
					...theme.fonts.bodySmall,
					fontFamily: 'sans-serif',
				},
			},
		}),
		[theme]
	);
};
