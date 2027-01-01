/**
 * External dependencies
 */
import React, { FC, useCallback, useMemo } from 'react';
import { View } from 'react-native';
import { Icon } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

/**
 * Internal dependencies
 */
import customThemes from '../../../../themes';
import ListItemMenuControl from '../../../../components/generic/wrapper/ListItemMenuControl';
import { useAppDispatch, useAppSelector } from '../../../../store/hooks';
import { setTheme } from '../../slice';
import { selectTheme } from '../../selectors';
import { DRAWER_ICON_SIZE } from '../../../../constants';

const ThemeControl: FC = () => {
	const { t } = useTranslation();

	const options = useMemo(
		() => [
			{
				key: 'system',
				label: 'systemSetting',
			},
			...Object.keys(customThemes).map((customThemeKey: string) => ({
				key: customThemeKey,
				label: customThemes[customThemeKey]?.label || '',
			})),
		],
		[]
	);

	const selectedTheme = useAppSelector(selectTheme);

	const dispatch = useAppDispatch();

	const handleChange = useCallback(
		(newVal: string) => dispatch(setTheme(newVal)),
		[
			dispatch,
		]
	);

	return (
		<ListItemMenuControl
			anchorLabel={t('appearance.selectTheme')}
			anchorLabelAppendSelected={true}
			options={options}
			setValue={handleChange}
			value={selectedTheme}
			anchorIcon={({ color, style }) => (
				<View style={style}>
					<Icon
						source="invert-colors"
						color={color}
						size={DRAWER_ICON_SIZE}
					/>
				</View>
			)}
		/>
	);
};

export default ThemeControl;
