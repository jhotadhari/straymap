/**
 * External dependencies
 */
import React, { FC, useCallback, useEffect, useMemo } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { useTheme } from 'react-native-paper';
import Animated from 'react-native-reanimated';

/**
 * Internal dependencies
 */
import { DrawerProps } from '../types';
import { selectSelectedKey, selectItemKeys } from '../selectors';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import DrawerContent from './DrawerContent';
import { setSelectedKey } from '../slice';
import DrawerContext from '../DrawerContext';
import DrawerHandles from './DrawerHandles';
import useBottomDrawerAwareHeights from '../hooks/useBottomDrawerAwareHeights';
import { SETTINGS_HANDLE_KEY } from '../constants';

const Drawer: FC<DrawerProps> = ({
	height,
	side,
	drawerWidth,
	outerWidth,
	showContent,
	gesture,
	animatedStyles,
	expand,
	getIsFullyCollapsed,
	setModalVisible,
}) => {
	const theme = useTheme();

	const dispatch = useAppDispatch();

	const itemKeys = useAppSelector((state) => selectItemKeys(state, { side }));

	const selectedItemKey = useAppSelector((state) => selectSelectedKey(state, { side }));

	const setSelectedItemKey = useCallback(
		(newSelectedKey?: string) => {
			dispatch(
				setSelectedKey({
					side,
					selectedKey: newSelectedKey,
				})
			);
		},
		[dispatch, side]
	);

	// On first open, select the first item, if none is selected.
	// The settings handle never becomes selected — tapping it opens the
	// drawer-control modal instead of drawer content.
	useEffect(() => {
		if (showContent && !selectedItemKey && itemKeys.length) {
			const firstContentItemKey = itemKeys.find((key) => key !== SETTINGS_HANDLE_KEY);
			if (firstContentItemKey) {
				setSelectedItemKey(firstContentItemKey);
			}
		}
	}, [
		setSelectedItemKey,
		showContent,
		selectedItemKey,
		itemKeys,
	]);

	// On no items, close drawer and set the selected item undefined.
	useEffect(() => {
		if (!itemKeys.length) {
			expand(false);
			setSelectedItemKey(undefined);
		}
	}, [
		setSelectedItemKey,
		itemKeys.length,
		expand,
	]);

	const styleWrapper: ViewStyle[] = useMemo(
		() => [
			styles.wrapper,
			{
				alignItems: 'left' === side ? 'flex-start' : 'flex-end',
				width: outerWidth,
				height,
			},
		],
		[
			side,
			outerWidth,
			height,
		]
	);

	const { animatedHeight } = useBottomDrawerAwareHeights(height);

	const styleDrawer = useMemo(
		() => [
			animatedStyles,
			animatedHeight,
			{
				width: drawerWidth,
				backgroundColor: theme.colors.background,
				zIndex: 30,
			},
		],
		[
			animatedStyles,
			animatedHeight,
			drawerWidth,
			theme,
		]
	);

	const drawerContextValue = useMemo(
		() => ({
			side,
			selectedItemKey,
			width: drawerWidth,
			height,
			getIsFullyCollapsed,
			setSelectedItemKey,
			expand,
		}),
		[
			side,
			selectedItemKey,
			drawerWidth,
			height,
			getIsFullyCollapsed,
			setSelectedItemKey,
			expand,
		]
	);

	return (
		<DrawerContext.Provider value={drawerContextValue}>
			<View style={styleWrapper}>
				<Animated.View style={styleDrawer}>
					<DrawerHandles
						setModalVisible={setModalVisible}
						side={side}
						gesture={gesture}
						expand={expand}
						getIsFullyCollapsed={getIsFullyCollapsed}
					/>

					{selectedItemKey && showContent && <DrawerContent />}
				</Animated.View>
			</View>
		</DrawerContext.Provider>
	);
};

const styles = StyleSheet.create({
	wrapper: {
		position: 'absolute',
		top: 0,
		left: 0,
	},
});

export default Drawer;
