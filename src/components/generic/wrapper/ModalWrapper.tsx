/**
 * External dependencies
 */
import React, { FC, memo, ReactNode, useCallback, useContext, useEffect, useMemo } from 'react';
import {
	Pressable,
	StyleSheet,
	StyleProp,
	ViewStyle,
	TouchableHighlight,
	Keyboard,
	LayoutChangeEvent,
	Dimensions,
	View,
	ScrollView,
	Modal as RNModal,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, Text, Icon } from 'react-native-paper';
import { BlurView } from '@react-native-community/blur';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
	Easing,
	ReduceMotion,
	useAnimatedStyle,
	useSharedValue,
	withTiming,
} from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

/**
 * Internal dependencies
 */
import { AppContext } from '../../../Context';
import {
	MODAL_WIDTH_FACTOR,
	MODAL_PADDING,
	OPACITY_DISABLED,
	DRAWER_ICON_SIZE,
} from '../../../constants';
import { sharedStyles } from '../../../sharedStyles';
import useKeyboardShown from '../../../compose/useKeyboardShown';
import { getHitSlop } from '../primitives/hitSlop';
import { registerOpenDialog } from '../../../lib/openDialogs';

const BACK_ICON_SIZE = DRAWER_ICON_SIZE;

const styles = StyleSheet.create({
	flex1: { flex: 1 },
	headerRow: {
		flexDirection: 'row',
		alignItems: 'center',
		marginBottom: 8,
		gap: 8,
		justifyContent: 'flex-start',
	},
	headerLabel: {
		flexShrink: 1,
	},
	backButton: { padding: 4 },
	contentInner: { paddingBottom: 6 * 8 },
	contentContainerScroll: { flexGrow: 1 },
});

const backButtonHitSlop = getHitSlop(BACK_ICON_SIZE + 2 * styles.backButton.padding);

const ModalWrapper: FC<{
	children?: ReactNode;
	visible: boolean;
	hasBackButton?: boolean;
	dismissDisabled?: boolean;
	onDismiss: () => void;
	headerLabel: string;
	innerStyle?: StyleProp<ViewStyle>;
	innerContainerStyle?: StyleProp<ViewStyle>;
	modalStyle?: StyleProp<ViewStyle>;
	backgroundBlur?: boolean;
	scrollEnabled?: boolean;
	onLayout?: (event: LayoutChangeEvent) => void;
}> = ({
	children,
	visible,
	hasBackButton = true,
	dismissDisabled = false,
	onDismiss,
	headerLabel,
	innerStyle,
	innerContainerStyle,
	modalStyle,
	backgroundBlur = true,
	scrollEnabled = true,
	onLayout,
}) => {
	// `screen.height` is the full physical screen (consistent across devices).
	// `window.height` varies by OEM — use screen for all math, subtract the
	// safe-area insets explicitly to get the usable area (`windowH`). The
	// window is edge-to-edge (Android 15+), so the insets are the status bar
	// and navigation bar heights.
	const { height: screenH, width } = Dimensions.get('screen');
	const insets = useSafeAreaInsets();
	const windowH = screenH - insets.top - insets.bottom;

	const theme = useTheme();
	const { t } = useTranslation();
	const context = useContext(AppContext);

	// For code outside of React.
	useEffect(() => (visible ? registerOpenDialog() : undefined), [visible]);

	// Track the keyboard's top edge from `endCoordinates.screenY` — this is
	// the Y coordinate of the keyboard's top in screen space.  It is more
	// reliable than `height` because it directly tells us the available
	// vertical space regardless of how the OEM reports keyboard dimensions.
	const { keyboardShown, keyboardScreenY } = useKeyboardShown();

	// Fixed height when keyboard is hidden — keeps stacked modals visually
	// consistent so it feels like the content changed, not a new modal.
	const modalHeight = windowH * 0.75;

	// When there's no keyboard the modal is absolutely-positioned at
	// `yogaTop` (centered in the window below the status bar).
	const yogaTop = insets.top + (windowH - modalHeight) / 2;

	const heightShared = useSharedValue(modalHeight);
	const topShared = useSharedValue(yogaTop);

	useEffect(() => {
		if (keyboardScreenY > 0) {
			const visibleH = keyboardScreenY - insets.top;
			const bottomGap = 0;
			const heightSlack = 4;
			const targetHeight = Math.max(windowH * 0.35, visibleH - heightSlack);
			// Position the top edge so the bottom edge sits exactly at
			// keyboardScreenY - bottomGap, never above the top inset.
			const targetTop = Math.max(insets.top, keyboardScreenY - bottomGap - targetHeight);
			heightShared.value = withTiming(targetHeight, {
				duration: 200,
				easing: Easing.inOut(Easing.quad),
				reduceMotion: ReduceMotion.System,
			});
			topShared.value = withTiming(targetTop, {
				duration: 200,
				easing: Easing.inOut(Easing.quad),
				reduceMotion: ReduceMotion.System,
			});
		} else {
			heightShared.value = withTiming(modalHeight, {
				duration: 200,
				easing: Easing.inOut(Easing.quad),
				reduceMotion: ReduceMotion.System,
			});
			topShared.value = withTiming(yogaTop, {
				duration: 200,
				easing: Easing.inOut(Easing.quad),
				reduceMotion: ReduceMotion.System,
			});
		}
	}, [
		keyboardScreenY,
		windowH,
		insets.top,
		modalHeight,
		yogaTop,
		heightShared,
		topShared,
	]);

	const modalAnimatedStyles = useAnimatedStyle(() => ({
		height: heightShared.value,
		top: topShared.value,
	}));

	const modalStyles: ViewStyle = useMemo(
		() => ({
			backgroundColor: theme.colors.background,
			width: width * MODAL_WIDTH_FACTOR,
			padding: MODAL_PADDING,
			borderColor: theme.colors.outline,
			borderWidth: 1,
			borderRadius: theme.roundness,
		}),
		[
			theme,
			width,
		]
	);

	const handleDismissAll = useCallback(() => {
		if (dismissDisabled) {
			return;
		}
		onDismiss();
		Keyboard.dismiss();
	}, [onDismiss, dismissDisabled]);

	const handleDismiss = useCallback(() => {
		if (dismissDisabled) {
			return;
		}
		if (keyboardShown) {
			Keyboard.dismiss();
		} else {
			onDismiss();
		}
	}, [
		onDismiss,
		keyboardShown,
		dismissDisabled,
	]);

	const styleBackButton = useMemo(
		() => [
			styles.backButton,
			{ borderRadius: theme.roundness },
			dismissDisabled ? { opacity: OPACITY_DISABLED } : undefined,
		],
		[theme, dismissDisabled]
	);

	const styleContent = useMemo(
		() => [sharedStyles.absolute, { paddingTop: insets.top }],
		[insets.top]
	);

	// Horizontal center for the absolutely-positioned modal.
	const modalLeft = (width - width * MODAL_WIDTH_FACTOR) / 2;

	const styleContentInner = useMemo(() => [styles.contentInner, innerStyle], [innerStyle]);

	return (
		<RNModal
			visible={visible}
			transparent
			animationType="none"
			onRequestClose={handleDismissAll}
			statusBarTranslucent
		>
			<GestureHandlerRootView style={styles.flex1}>
				<AppContext.Provider value={context}>
					{/* Backdrop — fills the modal window */}
					<Pressable
						style={sharedStyles.absolute}
						onPress={handleDismiss}
					>
						{backgroundBlur && (
							<BlurView
								style={sharedStyles.absolute}
								blurAmount={1}
								blurType={theme.dark ? 'dark' : 'light'}
							/>
						)}
					</Pressable>

					{/* Content — fills the modal window, centers its child */}
					<View style={styleContent}>
						<Animated.View
							style={[
								// eslint-disable-next-line react-native/no-inline-styles
								{
									position: 'absolute',
									left: modalLeft,
									width: width * MODAL_WIDTH_FACTOR,
								},
								modalAnimatedStyles,
							]}
						>
							<ScrollView
								scrollEnabled={scrollEnabled}
								onLayout={onLayout}
								style={[
									modalStyles,
									innerContainerStyle,
									modalStyle,
								]}
								contentContainerStyle={styles.contentContainerScroll}
								keyboardShouldPersistTaps="handled"
							>
								<View style={styles.headerRow}>
									{hasBackButton && (
										<TouchableHighlight
											underlayColor={theme.colors.elevation.level3}
											style={styleBackButton}
											onPress={handleDismiss}
											hitSlop={backButtonHitSlop}
											disabled={dismissDisabled}
											accessibilityLabel={t('a11y.back')}
										>
											<Icon
												source="arrow-left"
												size={BACK_ICON_SIZE}
											/>
										</TouchableHighlight>
									)}

									{headerLabel && (
										<View style={styles.headerLabel}>
											<Text style={theme.fonts.headlineSmall}>
												{headerLabel}
											</Text>
										</View>
									)}
								</View>

								<View style={styleContentInner}>{children}</View>
							</ScrollView>
						</Animated.View>
					</View>
				</AppContext.Provider>
			</GestureHandlerRootView>
		</RNModal>
	);
};

export default memo(ModalWrapper);
