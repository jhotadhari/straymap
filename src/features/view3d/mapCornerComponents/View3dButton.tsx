/**
 * External dependencies
 */
import React, { FC, useCallback, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

/**
 * Internal dependencies
 */
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { selectIsActive, selectIsEnabled } from '../selectors';
import { setIsActive } from '../slice';
import CornerButton from './CornerButton';

const View3dButton: FC = () => {
	const theme = useTheme();
	const { t } = useTranslation();
	const dispatch = useAppDispatch();
	const isEnabled = useAppSelector(selectIsEnabled);
	const isActive = useAppSelector(selectIsActive);

	const handlePress = useCallback(() => dispatch(setIsActive(!isActive)), [dispatch, isActive]);

	const styleText = useMemo(
		() => [
			styles.text,
			{ color: isActive ? theme.colors.onPrimary : theme.colors.onSurface },
		],
		[isActive, theme]
	);

	if (!isEnabled) {
		return null;
	}

	return (
		<CornerButton
			onPress={handlePress}
			isSelected={isActive}
			accessibilityLabel={t(isActive ? 'view3d.switchOff' : 'view3d.switchOn')}
		>
			<Text style={styleText}>3D</Text>
		</CornerButton>
	);
};

const styles = StyleSheet.create({
	text: { fontSize: 14, lineHeight: 18, fontWeight: 'bold' },
});

export default View3dButton;
