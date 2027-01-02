/**
 * The list of checked pages against the pages which the app really has.
 */

// jest.setup.js replaces the registry with a stub.
jest.unmock('../../features/FeatureRegistry');

// react-native-paper-dates bundles ESM deps that jest doesn't transform.
jest.mock('react-native-paper-dates', () => ({
	DatePickerInput: () => null,
	DatePickerModal: () => null,
	registerTranslation: () => {},
}));

/**
 * Internal dependencies
 */
import features from '../../features';
import { featureRegistry } from '../../features/FeatureRegistry';
import { PAGES } from '../ui';

it('lists every page of the app, and nothing else', () => {
	featureRegistry.registerAll(features);
	const registered = featureRegistry.getUiItems().map(({ key }) => key);

	// A new page: does opening and leaving it write something, go online, lose
	// or end something, or does it need something else first? Then add it to
	// PAGES in src/testCommands/ui.ts, as true or with the reason against it.
	expect({
		notChecked: registered.filter((key) => !(key in PAGES)),
		gone: Object.keys(PAGES).filter((key) => !registered.includes(key)),
	}).toEqual({ notChecked: [], gone: [] });
});
