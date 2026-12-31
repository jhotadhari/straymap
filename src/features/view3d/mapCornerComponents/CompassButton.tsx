/**
 * External dependencies
 */
import React, { FC, useCallback, useContext, useMemo, useState } from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { Icon, useTheme } from 'react-native-paper';
import { useMap } from 'react-native-mapsforge-vtm';
import type { MapPositionSharedValues } from 'react-native-mapsforge-vtm/reanimated';
import { useTranslation } from 'react-i18next';
import Animated, { runOnJS, useAnimatedReaction, useAnimatedStyle } from 'react-native-reanimated';

/**
 * Internal dependencies
 */
import { AppContext, MapContext } from '../../../Context';
import { useAppSelector } from '../../../store/hooks';
import { SWITCH_DURATION_MS } from '../constants';
import { selectIsTiltEnabled } from '../selectors';
import { isNorthUp } from '../utils';

const SIZE = 40;

/**
 * Lies on the map: first turned with it, then tilted with it. The map content is
 * turned clockwise by the bearing, and north with it.
 *
 * Turns a texture instead of text, so it needs another key when the color
 * changes, see LyingCenter.
 */
const Arrow: FC<{ position: MapPositionSharedValues; color: string }> = ({ position, color }) => {
	const { bearingSv, tiltSv } = position;
	const style = useAnimatedStyle(() => ({
		transform: [
			{ perspective: 100 },
			{ rotateX: `${tiltSv.value}deg` },
			{ rotateZ: `${bearingSv.value}deg` },
		],
	}));
	return (
		<Animated.View
			style={style}
			renderToHardwareTextureAndroid
		>
			<Icon
				source="navigation"
				color={color}
				size={28}
			/>
		</Animated.View>
	);
};

const Inner: FC<{ position: MapPositionSharedValues }> = ({ position }) => {
	const { bearingSv } = position;
	const theme = useTheme();
	const { t } = useTranslation();
	const { mapViewNativeNodeHandle } = useContext(AppContext);
	const { easeTo } = useMap(mapViewNativeNodeHandle);
	const isTiltEnabled = useAppSelector(selectIsTiltEnabled);

	const [isTurned, setIsTurned] = useState(false);
	useAnimatedReaction(
		() => !isNorthUp(bearingSv.value),
		(turned, previous) => {
			if (turned !== previous) {
				runOnJS(setIsTurned)(turned);
			}
		}
	);

	const styleButton = useMemo(
		() => [
			styles.button,
			{ backgroundColor: theme.colors.surface, borderColor: theme.colors.outline },
		],
		[theme]
	);

	const handlePress = useCallback(() => {
		easeTo({ tilt: 0, bearing: 0 }, { duration: SWITCH_DURATION_MS }).catch(() => {});
	}, [easeTo]);

	if (!isTiltEnabled && !isTurned) {
		return null;
	}

	return (
		<TouchableOpacity
			style={styleButton}
			onPress={handlePress}
			activeOpacity={0.6}
			accessibilityRole="button"
			accessibilityLabel={t('view3d.resetView')}
		>
			<Arrow
				key={theme.colors.error}
				position={position}
				color={theme.colors.error}
			/>
		</TouchableOpacity>
	);
};

/**
 * Arrow that points to north and lies on the map like a compass, so it shows how
 * the map is turned and tilted. Tapping it leads back to the view from above with
 * north up. Always there when the map can be tilted, otherwise only while it is
 * turned.
 */
const CompassButton: FC = () => {
	const { mapPositionSvRef } = useContext(MapContext);
	const position = mapPositionSvRef.current;
	return position ? <Inner position={position} /> : null;
};

const styles = StyleSheet.create({
	button: {
		width: SIZE,
		height: SIZE,
		borderRadius: SIZE / 2,
		borderWidth: 1,
		justifyContent: 'center',
		alignItems: 'center',
	},
});

export default CompassButton;
