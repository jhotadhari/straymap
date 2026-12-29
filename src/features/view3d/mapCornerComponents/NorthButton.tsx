/**
 * External dependencies
 */
import React, { FC, useCallback, useContext, useState } from 'react';
import { Icon, useTheme } from 'react-native-paper';
import { useMap } from 'react-native-mapsforge-vtm';
import { useTranslation } from 'react-i18next';
import Animated, {
	runOnJS,
	SharedValue,
	useAnimatedReaction,
	useAnimatedStyle,
} from 'react-native-reanimated';

/**
 * Internal dependencies
 */
import { AppContext, MapContext } from '../../../Context';
import { SWITCH_DURATION_MS } from '../constants';
import { isNorthUp } from '../utils';
import CornerButton from './CornerButton';

const Inner: FC<{ bearingSv: SharedValue<number> }> = ({ bearingSv }) => {
	const theme = useTheme();
	const { t } = useTranslation();
	const { mapViewNativeNodeHandle } = useContext(AppContext);
	const { easeTo } = useMap(mapViewNativeNodeHandle);

	const [isTurned, setIsTurned] = useState(false);
	useAnimatedReaction(
		() => !isNorthUp(bearingSv.value),
		(turned, previous) => {
			if (turned !== previous) {
				runOnJS(setIsTurned)(turned);
			}
		}
	);

	// The map content is turned clockwise by the bearing, and north with it.
	const styleNeedle = useAnimatedStyle(() => ({
		transform: [{ rotate: `${bearingSv.value}deg` }],
	}));

	const handlePress = useCallback(() => {
		easeTo({ bearing: 0 }, { duration: SWITCH_DURATION_MS }).catch(() => {});
	}, [easeTo]);

	if (!isTurned) {
		return null;
	}

	return (
		<CornerButton
			onPress={handlePress}
			accessibilityLabel={t('view3d.northUp')}
		>
			<Animated.View style={styleNeedle}>
				<Icon
					source="navigation"
					color={theme.colors.error}
					size={24}
				/>
			</Animated.View>
		</CornerButton>
	);
};

/** Needle that points to north while the map is turned. Tapping it turns the map back. */
const NorthButton: FC = () => {
	const { mapPositionSvRef } = useContext(MapContext);
	const bearingSv = mapPositionSvRef.current?.bearingSv;
	return bearingSv ? <Inner bearingSv={bearingSv} /> : null;
};

export default NorthButton;
