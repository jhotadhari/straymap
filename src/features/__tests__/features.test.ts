// jest.setup.js replaces the registry with a stub.
jest.unmock('../FeatureRegistry');

// react-native-paper-dates bundles ESM deps that jest doesn't transform.
jest.mock('react-native-paper-dates', () => ({
	DatePickerInput: () => null,
	DatePickerModal: () => null,
	registerTranslation: () => {},
}));

/**
 * Internal dependencies
 */
import '../../store/store';
import features from '../index';
import { FeatureRegistry } from '../FeatureRegistry';

describe('the features of the app', () => {
	it('pass the checks of the registry', () => {
		expect(Object.values(features).every(Boolean)).toBe(true);
		expect(() => new FeatureRegistry().registerAll(features)).not.toThrow();
	});
});
