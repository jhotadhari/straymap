/**
 * Test commands, only in test builds: imported by indexTestCommands.js and by
 * nothing else.
 *
 * 	adb shell "am start -a android.intent.action.VIEW -d 'straymaptest://state?n=1'"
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
});

Linking.addEventListener('url', ({ url }) => handleLink(url));
// The link which started the app.
Linking.getInitialURL().then(handleLink);
