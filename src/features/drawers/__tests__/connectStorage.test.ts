/**
 * Tests for drawers connectStorage — obsolete drawer key filtering and
 * reading the selected panels of older versions.
 */

/**
 * Internal dependencies
 */
import { filterObsoleteDrawerKeys, getSavedSelectedKeys } from '../connectStorage';

describe('filterObsoleteDrawerKeys', () => {
	it('filters out obsolete keys, keeps valid ones in order', () => {
		expect(
			filterObsoleteDrawerKeys([
				'searchPlace',
				'maps',
				'brouter',
				'routing',
			])
		).toEqual(['maps', 'routing']);
	});

	it('returns empty array when all keys are obsolete', () => {
		expect(
			filterObsoleteDrawerKeys([
				'searchPlace',
				'brouter',
				'position',
			])
		).toEqual([]);
	});

	it('returns empty array for empty input', () => {
		expect(filterObsoleteDrawerKeys([])).toEqual([]);
	});

	it('keeps valid keys unchanged', () => {
		expect(filterObsoleteDrawerKeys(['lines', 'maps'])).toEqual(['lines', 'maps']);
	});

	it('keeps the settings handle key', () => {
		expect(filterObsoleteDrawerKeys(['settingsHandle'])).toEqual(['settingsHandle']);
	});
});

describe('getSavedSelectedKeys', () => {
	it('reads the old keys when the new ones are missing', () => {
		expect(getSavedSelectedKeys({ activeKeyLeft: 'lines', activeKeyRight: 'maps' })).toEqual({
			selectedKeyLeft: 'lines',
			selectedKeyRight: 'maps',
		});
	});

	it('prefers the new keys, per side', () => {
		expect(
			getSavedSelectedKeys({
				selectedKeyLeft: 'routing',
				activeKeyLeft: 'lines',
				activeKeyRight: 'maps',
			})
		).toEqual({ selectedKeyLeft: 'routing', selectedKeyRight: 'maps' });
	});

	it('returns nothing for settings without a selection', () => {
		expect(getSavedSelectedKeys({})).toEqual({
			selectedKeyLeft: undefined,
			selectedKeyRight: undefined,
		});
	});
});
