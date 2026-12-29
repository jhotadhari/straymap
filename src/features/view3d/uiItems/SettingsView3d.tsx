/**
 * External dependencies
 */
import React, { FC, useCallback } from 'react';
import { ScrollView, StyleSheet, ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';

/**
 * Internal dependencies
 */
import NumericRowControl from '../../../components/generic/controls/NumericRowControl';
import ToggleRowControl from '../../../components/generic/controls/ToggleRowControl';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import {
	selectGlobe,
	selectHeightMultiplier,
	selectIsEnabled,
	selectNorthUpFromAbove,
	selectRestoreOnStart,
} from '../selectors';
import {
	isValidHeightMultiplier,
	setGlobe,
	setHeightMultiplier,
	setIsEnabled,
	setNorthUpFromAbove,
	setRestoreOnStart,
} from '../slice';

const SettingsView3d: FC<{ style?: ViewStyle }> = ({ style }) => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();

	const isEnabled = useAppSelector(selectIsEnabled);
	const northUpFromAbove = useAppSelector(selectNorthUpFromAbove);
	const restoreOnStart = useAppSelector(selectRestoreOnStart);
	const globe = useAppSelector(selectGlobe);
	const heightMultiplier = useAppSelector(selectHeightMultiplier);

	const handleEnabled = useCallback(
		() => dispatch(setIsEnabled(!isEnabled)),
		[dispatch, isEnabled]
	);
	const handleNorthUp = useCallback(
		() => dispatch(setNorthUpFromAbove(!northUpFromAbove)),
		[dispatch, northUpFromAbove]
	);
	const handleRestore = useCallback(
		() => dispatch(setRestoreOnStart(!restoreOnStart)),
		[dispatch, restoreOnStart]
	);
	const handleGlobe = useCallback(() => dispatch(setGlobe(!globe)), [dispatch, globe]);
	const handleMultiplier = useCallback(
		(value: number) => dispatch(setHeightMultiplier(value)),
		[dispatch]
	);

	return (
		<ScrollView
			style={style}
			contentContainerStyle={styles.content}
		>
			<ToggleRowControl
				label={t('view3d.enable')}
				value={isEnabled}
				onToggle={handleEnabled}
				Info={t('view3d.hintEnable')}
			/>
			<NumericRowControl
				label={t('view3d.heightMultiplier')}
				value={heightMultiplier}
				onUpdate={handleMultiplier}
				Info={t('view3d.hintHeightMultiplier')}
				numType="float"
				validate={isValidHeightMultiplier}
				disabled={!isEnabled}
			/>
			<ToggleRowControl
				label={t('view3d.globe')}
				value={globe}
				onToggle={handleGlobe}
				Info={t('view3d.hintGlobe')}
				disabled={!isEnabled}
			/>
			<ToggleRowControl
				label={t('view3d.restoreOnStart')}
				value={restoreOnStart}
				onToggle={handleRestore}
				Info={t('view3d.hintRestoreOnStart')}
				disabled={!isEnabled}
			/>
			<ToggleRowControl
				label={t('view3d.northUpFromAbove')}
				value={northUpFromAbove}
				onToggle={handleNorthUp}
				Info={t('view3d.hintNorthUpFromAbove')}
			/>
		</ScrollView>
	);
};

const styles = StyleSheet.create({
	content: { padding: 16, gap: 16 },
});

export default SettingsView3d;
