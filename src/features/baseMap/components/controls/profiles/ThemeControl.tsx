/**
 * External dependencies
 */
import { FC, useCallback, useMemo } from 'react';
import { View } from 'react-native';
import { Text, Icon } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { omit } from 'lodash-es';
import { sprintf } from 'sprintf-js';

import ButtonHighlight from '../../../../../components/generic/primitives/ButtonHighlight';
import HintLink from '../../../../../components/generic/primitives/HintLink';
import ThemeDownloadLinks from '../../ThemeDownloadLinks';
import MapDownloadButtons from '../../downloads/MapDownloadButtons';
import { useButtonProps } from '../../../../../compose/useButtonProps';

/**
 * react-native-mapsforge-vtm dependencies
 */
import { LayerMapsforge } from 'react-native-mapsforge-vtm';

import FileSourceRowControl from '../../../../../components/generic/controls/FileSourceRowControl';
import LoadingIndicator from '../../../../../components/generic/primitives/LoadingIndicator';
import { MapsforgeProfile, RenderStylesCache } from '../../../types';
import { useAppDispatch, useAppSelector } from '../../../../../store/hooks';
import { selectMapsforgeProfileTemp } from '../../../selectors';
import { setMapsforgeProfileTemp, setRenderStylesCache } from '../../../slice';
import { selectAppDirs } from '../../../../dirs/selectors';
import { getDirInfoCacheId } from '../../../../dirs/utils';
import { removeDirInfoCacheEntry } from '../../../../dirs/slice';
import { DRAWER_ICON_SIZE } from '../../../../../constants';

const extensions = ['xml'];
const DOWNLOAD_LISTS: ['theme'] = ['theme'];

const renderLoadingIndicator = () => <LoadingIndicator />;

const ResetCacheButton: FC<{
	renderStylesCache: RenderStylesCache;
	isFetchingTheme: boolean;
}> = ({ renderStylesCache, isFetchingTheme }) => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();

	const profileTemp = useAppSelector(selectMapsforgeProfileTemp);

	const appDirs = useAppSelector(selectAppDirs);

	const handlePress = useCallback(() => {
		if (profileTemp && null !== profileTemp.theme && 'string' === typeof profileTemp.theme) {
			dispatch(
				setRenderStylesCache({
					optionsMap: omit(renderStylesCache.optionsMap, profileTemp.theme),
					defaultsMap: omit(renderStylesCache.defaultsMap, profileTemp.theme),
				})
			);
		}
		dispatch(
			removeDirInfoCacheEntry(
				getDirInfoCacheId({
					navDirs: appDirs.mapstyles,
					extensions,
					recursive: true,
				})
			)
		);
	}, [
		appDirs?.mapstyles,
		dispatch,
		profileTemp,
		renderStylesCache.defaultsMap,
		renderStylesCache.optionsMap,
	]);

	const { nestedIconColor, ...buttonProps } = useButtonProps({ mode: 'text' });
	return isFetchingTheme ? undefined : (
		<ButtonHighlight
			{...buttonProps}
			compact
			onPress={handlePress}
			accessibilityLabel={t('baseMap.a11y.reloadThemes')}
		>
			<Icon
				source="refresh"
				size={DRAWER_ICON_SIZE}
				color={nestedIconColor}
			/>
		</ButtonHighlight>
	);
};

const themeInfoLinks = [
	{
		label: 'link.xmlRenderThemes',
		url: 'https://www.openandromaps.org/en/legend/elevate-mountain-hike-theme',
	},
	{
		label: 'link.xmlRenderThemesModify',
		url: 'https://github.com/mapsforge/mapsforge/blob/master/docs/Rendertheme.md',
	},
];
const styleThemeInfo = { gap: 10 };
export const ThemeInfo: FC<{}> = () => {
	const { t } = useTranslation();
	return (
		<View style={styleThemeInfo}>
			<Text>{t('baseMap.hint.mapsforgeProfileFile')}</Text>
			<ThemeDownloadLinks />
			{themeInfoLinks.map(({ label, url }) => (
				<HintLink
					key={url}
					label={t(label)}
					url={url}
				/>
			))}
		</View>
	);
};

const ThemeControl: FC<{
	renderStylesCache: RenderStylesCache;
	isFetchingTheme: boolean;
}> = ({ renderStylesCache, isFetchingTheme }) => {
	const { t } = useTranslation();

	const dispatch = useAppDispatch();

	const profileTemp = useAppSelector(selectMapsforgeProfileTemp);

	const appDirs = useAppSelector(selectAppDirs);

	const handleSelect = useCallback(
		(selectedOpt?: string) => {
			dispatch(
				setMapsforgeProfileTemp(
					(profileTemp) =>
						({
							...(profileTemp ?? {}),
							theme: selectedOpt,
						}) as MapsforgeProfile
				)
			);
		},
		[
			dispatch,
		]
	);

	const initialOptionsByPath = useMemo(
		() => ({
			[t('baseMap.builtInThemes') + ':']: [...LayerMapsforge.BUILT_IN_THEMES].map((key) => ({
				key,
				label: key,
			})),
		}),
		[t]
	);

	if (!appDirs?.mapstyles || !profileTemp) {
		return undefined;
	}

	return (
		<View>
			<FileSourceRowControl
				AlternativeButton={isFetchingTheme ? renderLoadingIndicator : undefined}
				label={t('baseMap.theme')}
				header={t('baseMap.selectTheme')}
				initialOptionsByPath={initialOptionsByPath}
				value={profileTemp?.theme}
				onSelect={handleSelect}
				After={
					<ResetCacheButton
						renderStylesCache={renderStylesCache}
						isFetchingTheme={isFetchingTheme}
					/>
				}
				extensions={extensions}
				dirs={appDirs.mapstyles}
				Info={<ThemeInfo />}
				filesHeading={sprintf(t('filesIn'), '(.xml)')}
				noFilesHeading={sprintf(t('noFilesIn'), '(.xml)')}
			/>

			<MapDownloadButtons lists={DOWNLOAD_LISTS} />
		</View>
	);
};

export default ThemeControl;
