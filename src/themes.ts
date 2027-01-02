/**
 * External dependencies
 */
import { MD3DarkTheme, MD3LightTheme } from 'react-native-paper';
import { set } from 'lodash-es';

/**
 * Internal dependencies
 */
import { ThemePropExtended } from './features/appearance/types';

const BlackTheme: ThemePropExtended = {
	...MD3DarkTheme,
	label: 'appearance.themeOptions.black',
	colors: {
		...MD3DarkTheme.colors,
		background: '#000',
		surface: '#000',
		elevation: {
			level0: 'transparent',
			// Note: Color values with transparency cause RN to transfer shadows to children nodes
			// instead of View component in Surface. Providing solid background fixes the issue.
			// Opaque color values generated with `palette.primary80` used as background
			level1: 'rgb(0, 0, 0)',
			level2: 'rgb(10, 10, 10)',
			level3: 'rgb(30, 30, 30)',
			level4: 'rgb(40, 40, 40)',
			level5: 'rgb(50, 50, 50)',
		},
	},
};

const themes: { [value: string]: ThemePropExtended } = {
	light: { ...MD3LightTheme, label: 'appearance.themeOptions.light' },
	dark: { ...MD3DarkTheme, label: 'appearance.themeOptions.dark' },
	black: BlackTheme,
};

/**
 * Icon of a side drawer handle while something of its panel is going on. The same in every theme:
 * at least 3:1 against the light and the dark background and against the normal icon colors, and
 * not red, which is for recording. It is `primary50` of the palette: `primary` itself is too pale
 * in the dark themes, and too close to the normal icon color in all of them.
 */
const colorActive = 'rgb(127, 103, 190)';

// Loop themes, apply custom colors
Object.keys(themes).forEach((key: string) => {
	// Custom colors
	const colorSuccess = themes[key].dark
		? {
				link: 'rgb(100, 150, 255)',
				success: 'rgb(130, 219, 126)',
				onSuccess: 'rgb(0, 57, 10)',
				successContainer: 'rgb(0, 83, 18)',
				onSuccessContainer: 'rgb(157, 248, 152)',
			}
		: {
				link: 'rgb(0, 0, 255)',
				success: 'rgb(16, 109, 32)',
				onSuccess: 'rgb(255, 255, 255)',
				successContainer: 'rgb(157, 248, 152)',
				onSuccessContainer: 'rgb(0, 34, 4)',
			};
	// Use lodash set because ts is complaining
	set(themes[key], 'colors', {
		...themes[key].colors,
		...colorSuccess,
		active: colorActive,
	});
});

export default themes;
