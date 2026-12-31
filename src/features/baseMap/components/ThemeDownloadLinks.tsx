/**
 * External dependencies
 */
import { FC } from 'react';
import { Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

/**
 * Internal dependencies
 */
import HintLink from '../../../components/generic/primitives/HintLink';

export const themeDownloadLinks = [
	{
		label: 'OpenAndroMaps Elevate & Elements by Tobias Kuehn',
		url: 'https://www.openandromaps.org/en/downloads',
	},
	{
		label: 'Outdoor & Desert by Bernard Mai',
		url: 'https://www.maiwolf.de/locus/',
	},
	{
		label: 'Tiramisù by Maki',
		url: 'https://github.com/IgorMagellan/Tiramisu',
	},
	{
		label: 'Alti by jhotadhari. Just a copy of elevate and andromaps_hike with landscape names copy of Desert',
		url: 'https://github.com/jhotadhari/Alti',
	},
];

/** Where to get render themes, with a heading. Shown wherever a theme is chosen. */
const ThemeDownloadLinks: FC = () => {
	const { t } = useTranslation();
	const theme = useTheme();

	return (
		<>
			<Text style={theme.fonts.bodyLarge}>{t('renderThemeDownloads') + ':'}</Text>
			{themeDownloadLinks.map(({ label, url }) => (
				<HintLink
					key={url}
					label={label}
					url={url}
				/>
			))}
		</>
	);
};

export default ThemeDownloadLinks;
