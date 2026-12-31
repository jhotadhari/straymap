/**
 * External dependencies
 */
import { FC, useCallback } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

/**
 * Internal dependencies
 */
import NumericRowControl from '../../../../components/generic/controls/NumericRowControl';
import OptionMenuRowControl from '../../../../components/generic/controls/OptionMenuRowControl';
import ToggleRowControl from '../../../../components/generic/controls/ToggleRowControl';
import { useAppDispatch, useAppSelector } from '../../../../store/hooks';
import WorldMapHint from '../../../baseMap/components/WorldMapHint';
import HgtControl from '../../../baseMap/components/controls/HgtControl';
import {
	selectHeightMultiplier,
	selectIsRotationEnabled,
	selectIsSuspended,
	selectIsTerrainEnabled,
	selectIsTiltEnabled,
	selectProjection,
} from '../../selectors';
import {
	isValidHeightMultiplier,
	Projection,
	PROJECTIONS,
	setHeightMultiplier,
	setIsRotationEnabled,
	setIsTerrainEnabled,
	setIsTiltEnabled,
	setProjection,
} from '../../slice';

const projectionOptions = PROJECTIONS.map((key) => ({
	key,
	label: `view3d.projections.${key}`,
}));

/** How the map is shown: projection, tilting, rotating and the ground. */
const MapViewControls: FC<{ style?: ViewStyle }> = ({ style }) => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();

	const projection = useAppSelector(selectProjection);
	const isTiltEnabled = useAppSelector(selectIsTiltEnabled);
	const isRotationEnabled = useAppSelector(selectIsRotationEnabled);
	const isTerrainEnabled = useAppSelector(selectIsTerrainEnabled);
	const isSuspended = useAppSelector(selectIsSuspended);
	const heightMultiplier = useAppSelector(selectHeightMultiplier);

	const handleProjection = useCallback(
		(value: string) => dispatch(setProjection(value as Projection)),
		[dispatch]
	);
	const handleTilt = useCallback(
		() => dispatch(setIsTiltEnabled(!isTiltEnabled)),
		[dispatch, isTiltEnabled]
	);
	const handleRotation = useCallback(
		() => dispatch(setIsRotationEnabled(!isRotationEnabled)),
		[dispatch, isRotationEnabled]
	);
	const handleTerrain = useCallback(
		() => dispatch(setIsTerrainEnabled(!isTerrainEnabled)),
		[dispatch, isTerrainEnabled]
	);
	const handleMultiplier = useCallback(
		(value: number) => dispatch(setHeightMultiplier(value)),
		[dispatch]
	);

	return (
		<View style={[styles.controls, style]}>
			{isSuspended && <Text>{t('view3d.suspended')}</Text>}
			<OptionMenuRowControl
				label={t('view3d.projection')}
				Info={t('view3d.hintProjection')}
				options={projectionOptions}
				value={projection}
				onUpdate={handleProjection}
			/>
			{projection === 'globe' && <WorldMapHint />}
			<ToggleRowControl
				label={t('view3d.tilt')}
				value={isTiltEnabled}
				onToggle={handleTilt}
				Info={t('view3d.hintTilt')}
			/>
			<ToggleRowControl
				label={t('view3d.rotate')}
				value={isRotationEnabled}
				onToggle={handleRotation}
				Info={t('view3d.hintRotate')}
			/>
			<ToggleRowControl
				label={t('view3d.terrain')}
				value={isTerrainEnabled}
				onToggle={handleTerrain}
				Info={t('view3d.hintTerrain')}
			/>
			<HgtControl />
			<NumericRowControl
				label={t('view3d.heightMultiplier')}
				value={heightMultiplier}
				onUpdate={handleMultiplier}
				Info={t('view3d.hintHeightMultiplier')}
				numType="float"
				validate={isValidHeightMultiplier}
			/>
		</View>
	);
};

const styles = StyleSheet.create({
	controls: { gap: 16 },
});

export default MapViewControls;
