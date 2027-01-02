/**
 * External dependencies
 */
import React, { useCallback, useContext, useMemo } from 'react';
import { StyleSheet, View, ViewProps } from 'react-native';
import { Button, Icon, useTheme } from 'react-native-paper';
import { ComposedGesture, GestureDetector, GestureType } from 'react-native-gesture-handler';
import { get } from 'lodash-es';
import { useTranslation } from 'react-i18next';

/**
 * Internal dependencies
 */
import ContrastIcon from '../../../components/generic/primitives/ContrastIcon';
import { featureRegistry } from '../../FeatureRegistry';
import DrawerContext from '../DrawerContext';
import { DrawerPanel } from '../types';
import { DRAWER_HANDLE_SIZE, DRAWER_ICON_SIZE } from '../constants';
import { useAppSelector } from '../../../store/hooks';

const selectNever = () => false;

const DrawerHandle = ({
	itemKey,
	gesture,
	onPress,
	style,
}: {
	itemKey?: string;
	gesture: ComposedGesture | GestureType;
	onPress?: () => void;
	style?: ViewProps['style'];
}) => {
	const theme = useTheme();
	const { t } = useTranslation();

	const { side, selectedItemKey } = useContext(DrawerContext);

	const drawerItem = useMemo(
		() =>
			get(featureRegistry.getDrawerPanels() as { [itemKey: string]: DrawerPanel }, [
				itemKey ?? '',
			]),
		[itemKey]
	);

	const { IconComponent, iconSource } = useMemo(() => {
		const IconComponent = get(drawerItem, 'IconComponent');
		const iconSource = IconComponent ? undefined : get(drawerItem, 'iconSource');
		return {
			IconComponent,
			iconSource,
		};
	}, [drawerItem]);

	const isSelected = itemKey && itemKey === selectedItemKey;

	const isActive = useAppSelector(drawerItem?.selectIsActive ?? selectNever);

	const panelLabel = drawerItem?.label;

	// Dark lines with a light edge, visible in front of light maps and dark space.
	const lineColor = theme.dark ? theme.colors.background : theme.colors.onBackground;
	const edgeColor = theme.dark ? theme.colors.onBackground : theme.colors.background;
	const normalColor = isSelected ? theme.colors.onBackground : lineColor;
	const color = isActive ? (get(theme.colors, 'active') as unknown as string) : normalColor;

	const containerStyle: ViewProps['style'] = useMemo(
		() => ({
			width: DRAWER_HANDLE_SIZE,
			height: DRAWER_HANDLE_SIZE + DRAWER_HANDLE_SIZE / 2,
			justifyContent: 'center',
			alignItems: 'center',
			...style,
		}),
		[style]
	);

	const styleHandle = useMemo(
		() => [
			styles.handle,
			{ backgroundColor: isSelected ? theme.colors.background : 'transparent' },
			'left' === side && styles.handleLeft,
			'right' === side && styles.handleRight,
		],
		[
			isSelected,
			theme,
			side,
		]
	);

	const outlineNode = useMemo(() => {
		const styleSide = [
			'left' === side && styles.handleLeft,
			'right' === side && styles.handleRight,
		];
		return (
			<>
				{!isSelected && (
					<View
						pointerEvents="none"
						style={[
							styles.edge,
							{ borderColor: edgeColor },
							styleSide,
						]}
					/>
				)}
				<View
					pointerEvents="none"
					style={[
						styles.line,
						{ borderColor: lineColor },
						styleSide,
					]}
				/>
			</>
		);
	}, [
		isSelected,
		side,
		edgeColor,
		lineColor,
	]);

	const renderIcon = useCallback(
		(iconColor: string, isEdge: boolean) => (
			<View style={styles.iconComponentWrapper}>
				{IconComponent && (
					<IconComponent
						color={iconColor}
						size={DRAWER_ICON_SIZE}
						{...(isEdge && { isEdge })}
					/>
				)}
				{iconSource && (
					<Icon
						source={iconSource}
						size={DRAWER_ICON_SIZE}
						color={iconColor}
					/>
				)}
			</View>
		),
		[IconComponent, iconSource]
	);

	const handlesNode = useMemo(() => {
		return (
			<View style={styleHandle}>
				{outlineNode}
				<Button
					compact={true}
					{...{
						...(onPress && { onPress }),
					}}
					accessibilityLabel={panelLabel ? t(panelLabel) : undefined}
				>
					<ContrastIcon
						renderIcon={renderIcon}
						color={color}
						edgeColor={isSelected ? undefined : edgeColor}
					/>
				</Button>
			</View>
		);
	}, [
		renderIcon,
		outlineNode,
		isSelected,
		color,
		edgeColor,
		styleHandle,
		onPress,
		panelLabel,
		t,
	]);

	return (
		<View style={containerStyle}>
			{/* RNGH 3.x mixed v2/v3 types: ComposedGesture (v3) | GestureType (v2) doesn't resolve against GestureDetector's union; as any is required */}
			<GestureDetector gesture={gesture as any}>{handlesNode}</GestureDetector>
		</View>
	);
};

const styles = StyleSheet.create({
	iconComponentWrapper: {
		width: DRAWER_ICON_SIZE,
		height: DRAWER_ICON_SIZE,
		overflow: 'hidden',
		alignItems: 'center',
		justifyContent: 'center',
	},
	handle: {
		width: DRAWER_HANDLE_SIZE,
		height: DRAWER_HANDLE_SIZE,
		justifyContent: 'center',
		alignItems: 'center',
	},
	line: {
		...StyleSheet.absoluteFill,
		borderWidth: 1,
	},
	// One pixel more on each side of the line
	edge: {
		position: 'absolute',
		top: -1,
		right: -1,
		bottom: -1,
		left: -1,
		borderWidth: 3,
	},
	handleLeft: {
		borderTopRightRadius: '50%',
		borderBottomRightRadius: '50%',
		borderLeftWidth: 0,
	},
	handleRight: {
		borderTopLeftRadius: '50%',
		borderBottomLeftRadius: '50%',
		borderRightWidth: 0,
	},
});

export default React.memo(DrawerHandle);
