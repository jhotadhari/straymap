/**
 * Test commands, only in test builds: imported by indexTestCommands.js and by
 * nothing else.
 *
 * 	adb shell "am start -a android.intent.action.VIEW -d 'straymaptest://state?n=1'"
 *
 * Without pausing the app, through TestCommandReceiver, which emits the same
 * event as a link:
 *
 * 	adb shell "am broadcast -a com.jhotadhari.straymap.TEST_COMMAND \
 * 		-p com.jhotadhari.straymap --es url 'straymaptest://state?n=1'"
 *
 * 	adb logcat -s ReactNativeJS | grep STRAYMAP-TEST
 */

/**
 * External dependencies
 */
import { Linking } from 'react-native';

/**
 * Internal dependencies
 */
import { store } from '../store/store';
import { altitudeService } from '../lib/AltitudeService';
import { setVersionSuffix } from '../lib/buildInfo';
import { getDrawerHandle } from '../lib/drawerHandles';
import { getIsDialogOpen } from '../lib/openDialogs';
import { featureRegistry } from '../features/FeatureRegistry';
import { dbConnection } from '../features/dbLoader/DBConnection';
import { selectItemKeys as selectTabKeys } from '../features/bottomDrawer/selectors';
import { createCommandHandler } from './handler';

// As the Android version name has it, see build.gradle.
setVersionSuffix('-test');

const handleLink = createCommandHandler({
	// The app's handle of the map for code outside of React.
	getMap: () => altitudeService.getHandle(),
	store,
	log: (line) => console.log(line),
	requestFrame: (callback) => requestAnimationFrame(callback),
	wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
	now: () => Date.now(),
	// The client is there once the database is.
	getIsFetching: () => !!dbConnection.queryClient?.isFetching(),
	setTimer: (callback, ms) => {
		const timer = setTimeout(callback, ms);
		return () => clearTimeout(timer);
	},
	getDrawer: getDrawerHandle,
	getIsDialogOpen,
	getPageKeys: () => featureRegistry.getUiItems().map(({ key }) => key),
	getPanelKeys: () => Object.keys(featureRegistry.getDrawerPanels()),
	getTabKeys: selectTabKeys,
});

Linking.addEventListener('url', ({ url }) => handleLink(url));
// The link which started the app.
Linking.getInitialURL().then(handleLink);
