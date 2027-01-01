/**
 * External dependencies
 */
import React, { FC, useCallback, useContext, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Sortable, { SortableFlexDragEndParams } from 'react-native-sortables';
import { ScrollView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

/**
 * Internal dependencies
 */
import { DrawerProps } from '../types';
import { selectSelectedKey, selectItemKeys, selectSortable } from '../selectors';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import DrawerHandle from './DrawerHandle';
import { setItemKeys } from '../slice';
import DrawerContext from '../DrawerContext';
import useBottomDrawerAwareHeights from '../hooks/useBottomDrawerAwareHeights';
import { DRAWER_HANDLE_SIZE, SETTINGS_HANDLE_KEY } from '../constants';
import { AppContext } from '../../../Context';
import useDropIndicatorStyle from '../../../compose/useDropIndicatorStyle';
import { PADDING } from '../../../components/MapCornerComponents';

const DrawerHandles: FC<
	Pick<DrawerProps, 'setModalVisible' | 'side' | 'gesture' | 'expand' | 'getIsFullyCollapsed'>
> = ({ setModalVisible, side, gesture, expand, getIsFullyCollapsed }) => {
	const dispatch = useAppDispatch();

	const itemKeys = useAppSelector((state) => selectItemKeys(state, { side }));
	const selectedItemKey = useAppSelector((state) => selectSelectedKey(state, { side }));
	const sortable = useAppSelector(selectSortable);

	const { setMoveEnabled, mapCornerComponentsHeight, bottomDrawerHeightSv } =
		useContext(AppContext);
	const { setSelectedItemKey, height: drawerHeight } = useContext(DrawerContext);

	const [scrollEnabled, setScrollEnabled] = useState(true);

	const dropIndicatorStyle = useDropIndicatorStyle();

	const draggableItems = useMemo(() => itemKeys.map((key) => ({ key })), [itemKeys]);

	const toggleModalVisible = useCallback(
		() => setModalVisible((visible) => !visible),
		[setModalVisible]
	);

	const handleDraggableItemPress = useCallback(
		({ key }: { key: string }) => {
			if (SETTINGS_HANDLE_KEY === key) {
				toggleModalVisible();
				return;
			}
			if (key === selectedItemKey) {
				expand(getIsFullyCollapsed());
			} else {
				setSelectedItemKey(key);
				if (getIsFullyCollapsed()) {
					expand(true);
				}
			}
		},
		[
			selectedItemKey,
			expand,
			getIsFullyCollapsed,
			setSelectedItemKey,
			toggleModalVisible,
		]
	);

	const handleDragStart = useCallback(() => {
		setScrollEnabled(false);
		setMoveEnabled?.(false);
	}, [setMoveEnabled]);

	const handleDragRelease = useCallback(
		({ indexToKey }: SortableFlexDragEndParams) => {
			setScrollEnabled(true);
			setMoveEnabled?.(true);
			dispatch(
				setItemKeys({
					side: side as 'left' | 'right',
					// SortableFlex appends '.$' to keys during drag; strip it back to the original key
					itemKeys: indexToKey.map((toKey) => toKey.replace('.$', '')),
				})
			);
		},
		[
			dispatch,
			setMoveEnabled,
			side,
		]
	);

	const getContainerHeight = useCallback(
		(itemsCount: number) =>
			itemsCount * DRAWER_HANDLE_SIZE + itemsCount * (DRAWER_HANDLE_SIZE / 2),
		[]
	);

	const height = useMemo(
		() => getContainerHeight(draggableItems.length),
		[
			draggableItems.length,
			getContainerHeight,
		]
	);

	const { baseMapHeight } = useBottomDrawerAwareHeights(drawerHeight || height);

	const animatedWrapperStyle = useAnimatedStyle(() => {
		const current = baseMapHeight - bottomDrawerHeightSv.value;
		return {
			height: current,
			maxHeight:
				'right' === side
					? current - ((mapCornerComponentsHeight ?? 0) + PADDING * 2)
					: current,
		};
	}, [
		baseMapHeight,
		side,
		mapCornerComponentsHeight,
	]);

	const styleContainer = useMemo(
		() => ({
			height,
		}),
		[height]
	);

	const handleSingleItemPress = useCallback(
		() => handleDraggableItemPress(draggableItems[0]),
		[handleDraggableItemPress, draggableItems]
	);

	// Memoized per-item press handlers for the non-sortable multi-item case
	// so DrawerHandle doesn't re-render from inline () => {} props.
	const handleItemPressMap = useMemo(() => {
		const map: Record<string, () => void> = {};
		draggableItems.forEach((item) => {
			map[item.key] = () => handleDraggableItemPress(item);
		});
		return map;
	}, [draggableItems, handleDraggableItemPress]);

	const styleWrapper = useMemo(
		() => [
			styles.wrapper,
			animatedWrapperStyle,
			'left' === side && styles.wrapperLeft,
			'right' === side && styles.wrapperRight,
		],
		[animatedWrapperStyle, side]
	);

	const styleScrollView = useMemo(() => [styles.scrollView, styles.scrollViewFill], []);

	if (draggableItems.length === 0) {
		return undefined;
	}

	return (
		<Animated.View style={styleWrapper}>
			<ScrollView
				scrollEnabled={scrollEnabled}
				style={styleScrollView}
			>
				<View style={styleContainer}>
					<View>
						{draggableItems.length > 1 && sortable && (
							// Intentional: long-press with no visual feedback, drag starts only after 500ms hold
							<Sortable.Flex
								itemEntering={null}
								gap={0}
								padding={0}
								sortEnabled
								customHandle={false}
								dragActivationDelay={500}
								showDropIndicator
								dropIndicatorStyle={dropIndicatorStyle}
								flexDirection="column"
								flexWrap="nowrap"
								reorderTriggerOrigin="touch"
								alignItems="center"
								onDragStart={handleDragStart}
								onDragEnd={handleDragRelease}
							>
								{draggableItems.map((item) => (
									<View
										key={item.key}
										style={styles.sortableItem}
									>
										<DrawerHandle
											itemKey={item.key}
											gesture={gesture}
											onPress={handleItemPressMap[item.key]}
										/>
									</View>
								))}
							</Sortable.Flex>
						)}
						{(draggableItems.length === 1 ||
							(draggableItems.length > 1 && !sortable)) &&
							draggableItems.map((item) => (
								<View
									key={item.key}
									style={styles.sortableItem}
								>
									<DrawerHandle
										itemKey={item.key}
										gesture={gesture}
										onPress={
											draggableItems.length === 1
												? handleSingleItemPress
												: handleItemPressMap[item.key]
										}
									/>
								</View>
							))}
					</View>
				</View>
			</ScrollView>
		</Animated.View>
	);
};

const styles = StyleSheet.create({
	wrapper: {
		position: 'absolute',
		width: DRAWER_HANDLE_SIZE,
		backgroundColor: 'transparent',
	},
	wrapperLeft: {
		right: 0,
		transform: [
			{ translateX: '100%' },
			{ translateX: -1 }, // because the borderWidth is `1`. See src/store/features/drawers/components/DrawerHandle.tsx styles.handle
		],
	},
	wrapperRight: {
		left: 0,
		transform: [
			{ translateX: '-100%' },
			{ translateX: 1 }, // because the borderWidth is `1`. See src/store/features/drawers/components/DrawerHandle.tsx styles.handle
		],
	},
	scrollView: {
		overflow: 'visible',
		width: DRAWER_HANDLE_SIZE,
	},
	scrollViewFill: {
		height: '100%',
	},
	sortableItem: {
		height: DRAWER_HANDLE_SIZE + DRAWER_HANDLE_SIZE / 2,
		width: DRAWER_HANDLE_SIZE,
	},
});

export default DrawerHandles;
