/**
 * External dependencies
 */
import { BackHandler, Dimensions, StyleSheet, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useCallback, useContext, useEffect, useMemo, useState } from 'react';

/**
 * Internal dependencies
 */
import Drawer from '../components/Drawer';
import useDrawerState from '../hooks/useDrawerState';
import DrawerControlModal from '../components/controls/DrawerControlModal';
import { AppContext } from '../../../Context';
import { getDrawerWidthResponsive } from '../utils';
import { useAppSelector } from '../../../store/hooks';
import { selectUiItemKeys } from '../../ui/selectors';
import { registerDrawerHandles } from '../../../lib/drawerHandles';

const Drawers = () => {
	const { drawerControlsRef, mapHeight } = useContext(AppContext);

	const uiItemsKeys = useAppSelector(selectUiItemKeys);
	const hidden = !!uiItemsKeys?.length;

	// Closed is exactly this far off the screen, see `getIsFullyCollapsed`.
	const drawerWidth = useMemo(
		() => getDrawerWidthResponsive(Dimensions.get('window').width),
		[]
	);

	const translationXLeft = useSharedValue(-drawerWidth);

	const translationXRight = useSharedValue(drawerWidth);

	const drawerStateLeft = useDrawerState({
		side: 'left',
		translationX: translationXLeft,
		translationXOther: translationXRight,
	});

	const drawerStateRight = useDrawerState({
		side: 'right',
		translationX: translationXRight,
		translationXOther: translationXLeft,
	});

	const backAction = useCallback(() => {
		let bubble = true;
		if (!drawerStateLeft.getIsFullyCollapsed()) {
			drawerStateLeft.expand(false);
			bubble = false;
		}
		if (!drawerStateRight.getIsFullyCollapsed()) {
			drawerStateRight.expand(false);
			bubble = false;
		}
		return !bubble;
	}, [
		drawerStateLeft,
		drawerStateRight,
	]);

	useEffect(() => {
		const controls = {
			left: {
				translationX: translationXLeft,
				getIsFullyCollapsed: drawerStateLeft.getIsFullyCollapsed,
				expand: drawerStateLeft.expand,
			},
			right: {
				translationX: translationXRight,
				getIsFullyCollapsed: drawerStateRight.getIsFullyCollapsed,
				expand: drawerStateRight.expand,
			},
		};
		drawerControlsRef.current = controls;
		// For code outside of React.
		return registerDrawerHandles(controls);
	}, [
		drawerStateLeft,
		drawerStateRight,
		drawerControlsRef,
		translationXLeft,
		translationXRight,
	]);

	useEffect(() => {
		const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
		return () => backHandler.remove();
	}, [backAction]);

	const [modalVisible, setModalVisible] = useState(false);

	return (
		<View style={styles.absolute}>
			{!hidden && (
				<View style={styles.absolute}>
					<Drawer
						height={mapHeight || 0}
						setModalVisible={setModalVisible}
						{...drawerStateLeft}
					/>

					<Drawer
						height={mapHeight || 0}
						setModalVisible={setModalVisible}
						{...drawerStateRight}
					/>
				</View>
			)}

			{modalVisible && (
				<DrawerControlModal
					modalVisible={modalVisible}
					setModalVisible={setModalVisible}
				/>
			)}
		</View>
	);
};

const styles = StyleSheet.create({
	absolute: { position: 'absolute' },
});

export default Drawers;
