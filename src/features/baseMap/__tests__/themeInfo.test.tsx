/**
 * The info of the "Theme" row says where to get themes.
 */

/**
 * External dependencies
 */
import React from 'react';
import { act, create } from 'react-test-renderer';

/**
 * Internal dependencies
 */
import { ThemeInfo } from '../components/controls/profiles/ThemeControl';
import { themeDownloadLinks } from '../components/ThemeDownloadLinks';

jest.mock('../../../store/hooks', () => ({}));
jest.mock('../../dirs/slice', () => ({}));
jest.mock('../selectors', () => ({}));
jest.mock('../slice', () => ({}));
jest.mock('react-native-paper', () => ({
	Text: 'Text',
	Icon: 'Icon',
	useTheme: () => ({ colors: {}, fonts: {} }),
}));
jest.mock('../../../components/generic/primitives/HintLink', () => 'HintLink');
jest.mock('../../../components/generic/controls/FileSourceRowControl', () => 'FileSource');
jest.mock('../../../components/generic/primitives/ButtonHighlight', () => 'ButtonHighlight');
jest.mock('../../../compose/useButtonProps', () => ({ useButtonProps: () => ({}) }));
jest.mock('react-native-mapsforge-vtm', () => ({ LayerMapsforge: { BUILT_IN_THEMES: [] } }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('ThemeInfo', () => {
	it('has every theme download link', () => {
		let renderer!: ReturnType<typeof create>;
		act(() => {
			renderer = create(<ThemeInfo />);
		});
		const urls = renderer.root.findAllByType('HintLink' as never).map((n) => n.props.url);

		expect(urls).toEqual(expect.arrayContaining(themeDownloadLinks.map(({ url }) => url)));
		act(() => renderer.unmount());
	});
});
