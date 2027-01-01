/**
 * Paper Button wrapper that adds a press-in/press-out background highlight.
 *
 * Usually used together with `useButtonProps` to have a consistent button
 * appearance (mode, colors, nestedIconColor) throughout the app:
 *
 *   const { nestedIconColor, ...buttonProps } = useButtonProps({ mode: 'text' });
 *   <ButtonHighlight {...buttonProps} compact onPress={...}>
 *     ...
 *   </ButtonHighlight>
 */

/**
 * External dependencies
 */
import { Props as ButtonProps } from 'react-native-paper/lib/typescript/components/Button/Button';
import { useTheme, Button } from 'react-native-paper';
import { forwardRef, memo, useCallback, useMemo, useState } from 'react';
import { GestureResponderEvent, StyleSheet, ViewStyle } from 'react-native';

/**
 * Internal dependencies
 */
import { getHitSlop } from './hitSlop';

// As in Paper's Button: the label's line height and its `marginVertical`.
const PAPER_LABEL_LINE_HEIGHT = 20;
const PAPER_LABEL_MARGIN_TEXT = 9;
const PAPER_LABEL_MARGIN = 10;

const ButtonHighlight = memo(
	forwardRef((props: ButtonProps, ref: React.ForwardedRef<any>) => {
		const [pressing, setPressing] = useState(false);
		const theme = useTheme();
		const { onPress, onPressIn, onPressOut, style, disabled, children, ...restProps } = props;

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

		const styleMerged = useMemo(
			() => [
				style,
				pressing ? { backgroundColor: theme.colors.elevation.level3 } : undefined,
			],
			[
				style,
				pressing,
				theme,
			]
		);

		const { mode = 'text', contentStyle } = restProps;
		const { marginVertical } = (StyleSheet.flatten(contentStyle) || {}) as ViewStyle;
		const height =
			PAPER_LABEL_LINE_HEIGHT +
			2 * ('text' === mode ? PAPER_LABEL_MARGIN_TEXT : PAPER_LABEL_MARGIN) +
			2 * ('number' === typeof marginVertical ? marginVertical : 0);
		// The same to the sides, which is enough for compact buttons of 40 dp or more.
		const hitSlop = getHitSlop(height);

		return (
			<Button
				hitSlop={hitSlop}
				{...restProps}
				ref={ref}
				disabled={disabled}
				onPress={disabled ? undefined : onPress}
				onPressIn={handlePressIn}
				onPressOut={handlePressOut}
				style={styleMerged}
			>
				{children}
			</Button>
		);
	})
);

export default ButtonHighlight;
