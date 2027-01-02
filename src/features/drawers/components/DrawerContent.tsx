/**
 * External dependencies
 */
import React, { FC, useContext, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { get } from 'lodash-es';
import { useTheme } from 'react-native-paper';
import Animated from 'react-native-reanimated';

/**
 * Internal dependencies
 */
import { featureRegistry } from '../../FeatureRegistry';
import DrawerContext from '../DrawerContext';
import { DrawerPanel } from '../types';
import useBottomDrawerAwareHeights from '../hooks/useBottomDrawerAwareHeights';

const handleSize = 50;

const DrawerContent: FC<{}> = () => {
	const { selectedItemKey, width, height } = useContext(DrawerContext);

	const theme = useTheme();
	const { isScrollContent, DisplayComponent } = useMemo(() => {
		if (!selectedItemKey) {
			return {};
		}
		let isScrollContent = false;
		let DisplayComponent:
			DrawerPanel['DisplayComponent'] | DrawerPanel['DisplayComponentScroll'] = get(
			featureRegistry.getDrawerPanels() as { [itemKey: string]: DrawerPanel },
			[
				selectedItemKey,
				'DisplayComponentScroll',
			]
		);

		if (DisplayComponent) {
			isScrollContent = true;
		} else {
			DisplayComponent = get(
				featureRegistry.getDrawerPanels() as { [itemKey: string]: DrawerPanel },
				[
					selectedItemKey,
					'DisplayComponent',
				]
			);
		}

		return {
			isScrollContent,
			DisplayComponent,
		};
	}, [selectedItemKey]);

	const [scrollEnabled, setScrollEnabled] = useState(true);

	useEffect(() => {
		setScrollEnabled(true);
	}, [DisplayComponent]);

	const { animatedHeight } = useBottomDrawerAwareHeights(height);

	const styleScrollView = useMemo(
		() => [
			styles.scrollView,
			{ backgroundColor: theme.colors.background, width },
			animatedHeight,
		],
		[
			theme,
			width,
			animatedHeight,
		]
	);

	if (!DisplayComponent) {
		return null;
	}

	return (
		<View style={styles.container}>
			{isScrollContent && DisplayComponent && (
				<Animated.ScrollView
					scrollEnabled={scrollEnabled}
					style={styleScrollView}
					contentContainerStyle={styles.scrollContent}
				>
					<DisplayComponent
						scrollEnabled={scrollEnabled}
						setScrollEnabled={setScrollEnabled}
					/>
				</Animated.ScrollView>
			)}

			{!isScrollContent && DisplayComponent && (
				<Animated.View style={[animatedHeight, { width }]}>
					<DisplayComponent />
				</Animated.View>
			)}
		</View>
	);
};

const styles = StyleSheet.create({
	container: { marginTop: handleSize / 4 },
	scrollView: { position: 'absolute' },
	scrollContent: { paddingBottom: 16 },
});

export default DrawerContent;
