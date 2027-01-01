/**
 * External dependencies
 */
import { useTheme, IconButton, IconButtonProps } from 'react-native-paper';
import { memo, useCallback, useMemo, useState } from 'react';
import { GestureResponderEvent, StyleSheet, ViewStyle } from 'react-native';

/**
 * Internal dependencies
 */
import { getHitSlop } from './hitSlop';

// A Paper internal, for the ripple colour of its IconButton. It may move with an upgrade, so the
// app has to start without it: then Android's default ripple is used, a slightly different tint.
// The `require` has to stay directly in the `try`, so that Metro bundles without the file, too.
type GetIconButtonColor =
	typeof import('react-native-paper/lib/typescript/components/IconButton/utils').getIconButtonColor;
let getIconButtonColor: GetIconButtonColor | undefined;
try {
	getIconButtonColor =
		require('react-native-paper/lib/commonjs/components/IconButton/utils').getIconButtonColor;
} catch {
	getIconButtonColor = undefined;
}

// As in Paper's IconButton: its default size, and the padding around the icon.
const PAPER_ICON_SIZE = 24;
const PAPER_ICON_PADDING = 8;

const IconButtonHighlight = (
	props: IconButtonProps & {
		stylePressing?: IconButtonProps['style'];
	}
) => {
	const [pressing, setPressing] = useState(false);
	const theme = useTheme();
	const { onPressIn, onPressOut, style, stylePressing, ...restProps } = props;

	const handlePressIn = useCallback(
		(e: GestureResponderEvent) => {
			setPressing(true);
			onPressIn ? onPressIn(e) : null;
		},
		[onPressIn]
	);

	const handlePressOut = useCallback(
		(e: GestureResponderEvent) => {
			setPressing(false);
			onPressOut ? onPressOut(e) : null;
		},
		[onPressOut]
	);

	// Paper's container clips, which would cut off the hitSlop of the touchable inside.
	const styleMerged = useMemo(
		() => [
			styles.container,
			style,
			...(pressing
				? [
						{ backgroundColor: theme.colors.elevation.level3 },
						stylePressing,
					]
				: []),
		],
		[
			style,
			stylePressing,
			pressing,
			theme,
		]
	);

	const {
		size = PAPER_ICON_SIZE,
		mode,
		selected,
		disabled,
		iconColor,
		containerColor,
		rippleColor,
	} = restProps;

	const flatStyle = (StyleSheet.flatten(style) || {}) as ViewStyle;
	const containerSize = size + 2 * PAPER_ICON_PADDING;
	const borderWidth = flatStyle.borderWidth ?? ('outlined' === mode && !selected ? 1 : 0);
	// The touchable is inside the border.
	const touchableSize = containerSize - 2 * borderWidth;

	const slop = getHitSlop(touchableSize);
	// A negative margin means that the neighbour already overlaps, so nothing to the sides.
	const marginHorizontal = flatStyle.marginHorizontal;
	const slopHorizontal = 'number' === typeof marginHorizontal && marginHorizontal < 0 ? 0 : slop;

	const hitSlop = useMemo(
		() => ({ top: slop, bottom: slop, left: slopHorizontal, right: slopHorizontal }),
		[slop, slopHorizontal]
	);

	// Without the clipping container the ripple would grow beyond the button, so it gets a radius.
	const background = useMemo(
		() => ({
			...('function' === typeof getIconButtonColor && {
				color: getIconButtonColor({
					theme,
					disabled,
					selected,
					mode,
					customIconColor: iconColor,
					customContainerColor: containerColor,
					customRippleColor: rippleColor,
				}).rippleColor,
			}),
			borderless: true,
			foreground: true,
			radius: touchableSize / 2,
		}),
		[
			theme,
			disabled,
			selected,
			mode,
			iconColor,
			containerColor,
			rippleColor,
			touchableSize,
		]
	);

	return (
		<IconButton
			hitSlop={hitSlop}
			background={background}
			{...restProps}
			onPressIn={handlePressIn}
			onPressOut={handlePressOut}
			style={styleMerged}
		/>
	);
};

const styles = StyleSheet.create({
	container: { overflow: 'visible' },
});

export default memo(IconButtonHighlight);
