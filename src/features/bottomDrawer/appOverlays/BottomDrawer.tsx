/**
 * External dependencies
 */
import React, { FC, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Dimensions, StyleSheet, View, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Internal dependencies
 */
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { selectActiveKey, selectItemKeys } from '../selectors';
import { setActiveKey } from '../slice';
import BottomDrawerContext from '../BottomDrawerContext';
import useBottomDrawerState from '../hooks/useBottomDrawerState';
import BottomDrawerHandle from '../components/BottomDrawerHandle';
import BottomDrawerContent from '../components/BottomDrawerContent';
import { AppContext } from '../../../Context';
import { BOTTOM_DRAWER_CONTENT_HEIGHT } from '../constants';
import { registerDrawerHandles } from '../../../lib/drawerHandles';

const BottomDrawer: FC = () => {
	const dispatch = useAppDispatch();

	const { setBottomBarHeight, bottomDrawerControlsRef, bottomDrawerHeightSv } =
		useContext(AppContext);

	const itemKeys = useAppSelector(selectItemKeys);
	const activeItemKey = useAppSelector(selectActiveKey);

	const { width } = useMemo(() => Dimensions.get('window'), []);

	const insets = useSafeAreaInsets();

	// Last settled height reported by the drawer (0 = collapsed at mount).
	// Updated on every settle so the re-report below never falls back to
	// the collapsed value while the drawer is open.
	const settledHeightRef = useRef(0);

	const handleSettle = useCallback(
		(height: number) => {
			settledHeightRef.current = height;
			setBottomBarHeight?.((prev) => ({
				...prev,
				bottomDrawer: itemKeys.length ? height + insets.bottom : 0,
			}));
		},
		[
			setBottomBarHeight,
			itemKeys.length,
			insets.bottom,
		]
	);

	const { showContent, gesture, animatedStyles, height, expand, getIsFullyCollapsed } =
		useBottomDrawerState({ onSettle: handleSettle, height: bottomDrawerHeightSv });

	const setActiveItemKey = useCallback(
		(newActiveKey?: string) => {
			dispatch(setActiveKey(newActiveKey));
		},
		[dispatch]
	);

	const [settingsModalVisible, setSettingsModalVisible] = useState(false);

	// On first open, set first item active, if nothing active.
	useEffect(() => {
		if (showContent && !activeItemKey && itemKeys.length) {
			setActiveItemKey(itemKeys[0]);
		}
	}, [
		showContent,
		activeItemKey,
		itemKeys,
		setActiveItemKey,
	]);

	// Derived item keys can disappear (routing stopped, chart untoggled):
	// clear a stale active key so the handle/content fall back to the first
	// available item. Also close any open item settings modal — its rows
	// would target a chart that no longer exists.
	useEffect(() => {
		if (activeItemKey && !itemKeys.includes(activeItemKey)) {
			setActiveItemKey(undefined);
			setSettingsModalVisible(false);
		}
	}, [
		activeItemKey,
		itemKeys,
		setActiveItemKey,
	]);

	const effectiveActiveItemKey = useMemo(
		() => (activeItemKey && itemKeys.includes(activeItemKey) ? activeItemKey : undefined),
		[activeItemKey, itemKeys]
	);

	// On no items, collapse the drawer and clear the active item. Guarded
	// so an already-collapsed drawer with no active item doesn't dispatch
	// no-op state writes (and trigger a persistence save) on every startup.
	useEffect(() => {
		if (!itemKeys.length && (activeItemKey || !getIsFullyCollapsed())) {
			expand(false);
			setActiveItemKey(undefined);
		}
	}, [
		itemKeys.length,
		activeItemKey,
		expand,
		setActiveItemKey,
		getIsFullyCollapsed,
	]);

	// Keep the side drawers' mapHeight in sync: re-report the current settled
	// height (or zero when there are no items) whenever the item set changes.
	// Reporting the collapsed height here would make mapHeight too tall while
	// the drawer is open — side drawer content would extend behind the open
	// drawer (bottom part unreachable).
	useEffect(() => {
		handleSettle(itemKeys.length ? settledHeightRef.current : 0);
	}, [
		itemKeys.length,
		handleSettle,
	]);

	// Wire the imperative controls so other logic can open/close the drawer.
	useEffect(() => {
		const controls = {
			height,
			getIsFullyCollapsed,
			expand,
		};
		bottomDrawerControlsRef.current = controls;
		// For code outside of React.
		return registerDrawerHandles({ bottom: controls });
	}, [
		bottomDrawerControlsRef,
		height,
		getIsFullyCollapsed,
		expand,
	]);

	const contextValue = useMemo(
		() => ({
			activeItemKey: effectiveActiveItemKey,
			width,
			height: BOTTOM_DRAWER_CONTENT_HEIGHT,
			getIsFullyCollapsed,
			setActiveItemKey,
			expand,
			settingsModalVisible,
			setSettingsModalVisible,
		}),
		[
			effectiveActiveItemKey,
			width,
			getIsFullyCollapsed,
			setActiveItemKey,
			expand,
			settingsModalVisible,
		]
	);

	const styleContainer: ViewStyle[] = useMemo(
		() => [styles.container, animatedStyles],
		[animatedStyles]
	);

	const styleInsetWrapper: ViewStyle[] = useMemo(
		() => [
			styles.insetWrapper,
			{ paddingBottom: insets.bottom },
		],
		[insets.bottom]
	);

	if (!itemKeys.length) {
		return null;
	}

	return (
		<BottomDrawerContext.Provider value={contextValue}>
			<View style={styleInsetWrapper}>
				<Animated.View style={styleContainer}>
					{showContent && effectiveActiveItemKey && <BottomDrawerContent />}
					{/* Rendered after the content so the straddling grab line stays on top */}
					<BottomDrawerHandle
						gesture={gesture}
						heightSv={height}
					/>
				</Animated.View>
			</View>
		</BottomDrawerContext.Provider>
	);
};

const styles = StyleSheet.create({
	container: {
		flexDirection: 'column',
		zIndex: 40, // above side drawers (30), below dashboard (50)
	},
	insetWrapper: {
		flexDirection: 'column',
		zIndex: 40, // above side drawers (30), below dashboard (50)
	},
});

export default BottomDrawer;
