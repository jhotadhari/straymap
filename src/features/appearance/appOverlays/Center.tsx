/**
 * External dependencies
 */
import React, { FC, memo, ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { Dimensions, Image, StyleSheet, View } from 'react-native';
import { Icon } from 'react-native-paper';
import { SvgXml } from 'react-native-svg';
import { readFile } from 'react-native-fs';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { TerrainCursor } from 'react-native-mapsforge-vtm';
import type { MapPositionSharedValues } from 'react-native-mapsforge-vtm/reanimated';

/**
 * Internal dependencies
 */
import { useAppSelector } from '../../../store/hooks';
import { selectCursor } from '../selectors';
import { CursorConfig } from '../types';
import { AppContext, MapContext } from '../../../Context';
import useBottomDrawerAwareHeights from '../../drawers/hooks/useBottomDrawerAwareHeights';

/** Whether it is an icon of the font, otherwise it is a file. */
const isFontIcon = (iconSource: string) =>
	!iconSource.startsWith('content://') && !iconSource.startsWith('/');

const CenterInnerComponent = ({ cursor }: { cursor?: CursorConfig }) => {
	const cursorConfigFromStore = useAppSelector(selectCursor);

	const cursorConfig = cursor || cursorConfigFromStore;

	const [xml, setXml] = useState('');

	useEffect(() => {
		if (
			cursorConfig &&
			(cursorConfig.iconSource.startsWith('content://') ||
				cursorConfig.iconSource.startsWith('/')) &&
			cursorConfig.iconSource.endsWith('.svg')
		) {
			readFile(cursorConfig.iconSource, 'utf8')
				.then((newXml: string) => {
					setXml(newXml);
				})
				.catch((err: any) => {
					console.log('ERROR readFile', err);
				});
		} else {
			setXml('');
		}
	}, [cursorConfig]);

	const styleSize = useMemo(
		() => ({ width: cursorConfig?.size, height: cursorConfig?.size }),
		[cursorConfig?.size]
	);

	const imgSource = useMemo(
		() => ({
			uri: cursorConfig?.iconSource.startsWith('/')
				? 'file://' + cursorConfig?.iconSource
				: cursorConfig?.iconSource,
		}),
		[cursorConfig?.iconSource]
	);

	return (
		<View>
			{cursorConfig && isFontIcon(cursorConfig.iconSource) && (
				<Icon
					source={cursorConfig.iconSource}
					color={cursorConfig.color}
					size={cursorConfig.size}
				/>
			)}

			{cursorConfig && cursorConfig.iconSource.toLowerCase().endsWith('.svg') && xml && (
				<View style={styleSize}>
					<SvgXml
						xml={xml}
						width="100%"
						height="100%"
					/>
				</View>
			)}

			{cursorConfig && cursorConfig.iconSource.toLowerCase().endsWith('.png') && (
				<View style={styleSize}>
					<Image
						source={imgSource}
						style={styleSize}
					/>
				</View>
			)}
		</View>
	);
};

CenterInnerComponent.displayName = 'CenterInner';

export const CenterInner = memo(CenterInnerComponent);

/** Distance of the viewer in vtm, as a multiple of the width of the map. */
const VIEW_DISTANCE = 3;

/**
 * Lies on the ground like a coin: tilted with the map, but not with each slope.
 * The ground below the center of the map is always at the center of the screen.
 *
 * As a texture it needs another key when the content changes: while a dialog
 * blurs the app, Android doesn't draw changes inside of a texture.
 */
const LyingCenter: FC<{
	position: MapPositionSharedValues;
	isTexture: boolean;
	children: ReactNode;
}> = ({ position, isTexture, children }) => {
	const { tiltSv, viewportWidthSv } = position;
	const style = useAnimatedStyle(() => ({
		transform: [
			{ perspective: VIEW_DISTANCE * (viewportWidthSv.value || 400) },
			{ rotateX: `${tiltSv.value}deg` },
		],
	}));
	return (
		<Animated.View
			style={[styles.lying, style]}
			// Icons of the font are text. Drawn with another matrix in each frame, it
			// fills Android's text cache until the app freezes. So only a texture is tilted.
			renderToHardwareTextureAndroid={isTexture}
		>
			{children}
		</Animated.View>
	);
};

const Center = () => {
	const { mapPositionSvRef } = useContext(MapContext);
	const cursor = useAppSelector(selectCursor);
	const in3d = cursor?.in3d;
	// Files are no text, and are loaded later than their view is there.
	const isTexture = !!cursor && isFontIcon(cursor.iconSource);
	const position = mapPositionSvRef.current;
	const { mapHeight, mapViewNativeNodeHandle } = useContext(AppContext);
	const { width } = useMemo(() => Dimensions.get('window'), []);

	// Map height without the bottom drawer's (settled) contribution. The
	// drawer's open height animates on the UI thread; subtracting the shared
	// value keeps the cursor centered on the shrinking map at 60fps.
	const { animatedHeight } = useBottomDrawerAwareHeights(mapHeight);

	const styleWrapper = useMemo(
		() => [
			styles.wrapper,
			{ width },
			animatedHeight,
		],
		[width, animatedHeight]
	);

	return (
		<Animated.View
			style={styleWrapper}
			pointerEvents="none"
		>
			{position && in3d !== 'upright' ? (
				<LyingCenter
					key={isTexture ? `${cursor.iconSource} ${cursor.color} ${cursor.size}` : 'file'}
					position={position}
					isTexture={isTexture}
				>
					{in3d === 'projected' ? (
						// Without terrain it is an ordinary view, and lies flat, too.
						<TerrainCursor nativeNodeHandle={mapViewNativeNodeHandle}>
							<CenterInner />
						</TerrainCursor>
					) : (
						<CenterInner />
					)}
				</LyingCenter>
			) : (
				<CenterInner />
			)}
		</Animated.View>
	);
};

const styles = StyleSheet.create({
	wrapper: {
		position: 'absolute',
		top: 0,
		left: 0,
		justifyContent: 'center',
		alignItems: 'center',
	},
	// Room around icons that reach to their edge: the texture ends with the view.
	lying: {
		padding: 1,
	},
});

export default Center;
