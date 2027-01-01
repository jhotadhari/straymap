/**
 * External dependencies
 */
import { FC, Fragment, useCallback, useContext, useEffect, useMemo } from 'react';
import { useTheme, Icon, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { View, BackHandler, TouchableHighlight, StyleSheet, LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Internal dependencies
 */
import { featureRegistry } from '../../FeatureRegistry';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { selectUiItemKeys } from '../selectors';
import { setUiItemKeys } from '../slice';
import LoadingBar from './LoadingBar';
import { AppContext } from '../../../Context';
import { DashboardWrapped } from '../../dashboard/appOverlays/Dashboard';
import { selectItemsCount } from '../../dashboard/selectors';

const TopAppBarMenu: FC<{ handleMenuPress?: () => void }> = ({ handleMenuPress }) => {
	const theme = useTheme();
	const { t } = useTranslation();
	return (
		<TouchableHighlight
			style={styles.button}
			underlayColor={theme.colors.elevation.level3}
			onPress={handleMenuPress}
			accessibilityLabel={handleMenuPress ? t('ui.items.settings') : undefined}
		>
			<View>
				<Icon
					size={30}
					source="menu"
				/>
			</View>
		</TouchableHighlight>
	);
};

const TopAppBar: FC = () => {
	const { t } = useTranslation();

	const { setTopAppBarHeight } = useContext(AppContext);

	const insets = useSafeAreaInsets();

	const theme = useTheme();

	const dispatch = useAppDispatch();

	const uiItemsKeys = useAppSelector(selectUiItemKeys);

	const appBarTitle = useMemo(
		() =>
			uiItemsKeys
				.map((key) => featureRegistry.getUiItems().find((item) => item.key === key))
				.filter((item) => item != null)
				.map((item) => t(item.label))
				.join(' / '),
		[uiItemsKeys, t]
	);

	const backAction = useCallback(() => {
		if (uiItemsKeys.length) {
			dispatch(setUiItemKeys([...uiItemsKeys].slice(0, Math.max(0, uiItemsKeys.length - 1))));
			return true;
		}
		return false;
	}, [dispatch, uiItemsKeys]);

	useEffect(() => {
		const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
		return () => backHandler.remove();
	}, [backAction]);

	const topItemsCount = useAppSelector((state) => selectItemsCount(state, 'top'));

	const isDashboardSettings =
		uiItemsKeys.length && uiItemsKeys[uiItemsKeys.length - 1] === 'dashboard';

	const showTopDashboard = !uiItemsKeys.length || (topItemsCount > 0 && isDashboardSettings);

	const showMenuBtn = !uiItemsKeys.length || (topItemsCount > 0 && isDashboardSettings);

	const handleMenuPress = useCallback(() => {
		if (!uiItemsKeys.length) {
			dispatch(setUiItemKeys(['settings']));
		}
	}, [dispatch, uiItemsKeys]);

	const handleLayout = useCallback(
		(e: LayoutChangeEvent) => {
			const { height } = e.nativeEvent.layout;
			setTopAppBarHeight && setTopAppBarHeight(height);
		},
		[setTopAppBarHeight]
	);

	const styleOuter = useMemo(() => ({ paddingTop: insets.top }), [insets.top]);

	return (
		<View
			onLayout={handleLayout}
			style={styleOuter}
		>
			<View style={styleBar}>
				{!showTopDashboard && (
					<Fragment>
						{uiItemsKeys.length && (
							<TouchableHighlight
								style={styles.button}
								underlayColor={theme.colors.elevation.level3}
								onPress={backAction}
								accessibilityLabel={t('ui.a11y.back')}
							>
								<Icon
									source="arrow-left"
									size={30}
								/>
							</TouchableHighlight>
						)}

						<View style={styles.appBarTitle}>
							<Text
								style={theme.fonts.headlineSmall}
								numberOfLines={1}
								ellipsizeMode="head"
							>
								{appBarTitle}
							</Text>
						</View>
					</Fragment>
				)}

				{showTopDashboard && <DashboardWrapped position="top" />}

				{/* Fix app bar height. because the visible button is absolute and dosen't provide a height */}
				<View style={styles.menuFix}>
					<TopAppBarMenu />
				</View>

				{showMenuBtn && (
					<View style={styles.menuAbsolute}>
						<TopAppBarMenu handleMenuPress={handleMenuPress} />
					</View>
				)}
			</View>

			<LoadingBar />
		</View>
	);
};

const styles = StyleSheet.create({
	appBarTitle: {
		flex: 1,
		overflow: 'hidden',
	},
	bar: {
		flexDirection: 'row',
		alignItems: 'center',
		position: 'relative',
	},
	zObove: { zIndex: 999 },
	button: {
		padding: 10,
		marginLeft: 5,
		marginRight: 5,
	},
	menu: { minWidth: 175 },
	menuFix: { right: 999 },
	menuAbsolute: {
		position: 'absolute',
		right: 4,
		zIndex: 999,
	},
});

const styleBar = [styles.bar, styles.zObove];

export default TopAppBar;
