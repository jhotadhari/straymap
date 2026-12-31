/**
 * Opening a picker reads the folders again.
 */

/**
 * External dependencies
 */
import React from 'react';
import { act, create } from 'react-test-renderer';

/**
 * Internal dependencies
 */
import FileSourceRowControl from '../FileSourceRowControl';

const mockRefresh = jest.fn();
// The same object on every render, as the store gives it.
const mockDirsInfo = {};

jest.mock('../../../../features/dirs/hooks/useDirsInfo', () => ({
	__esModule: true,
	default: () => ({ dirsInfo: mockDirsInfo, isLoading: false, refresh: mockRefresh }),
}));
// A stable `t`, as in the app; the control builds its options again when it changes.
const mockTranslation = { t: (key: string) => key };
jest.mock('react-i18next', () => ({ useTranslation: () => mockTranslation }));
jest.mock('../../../../compose/useButtonProps', () => ({ useButtonProps: () => ({}) }));
jest.mock('react-native-paper', () => ({ useTheme: () => ({ colors: {}, fonts: {} }) }));
jest.mock('../../primitives/ButtonHighlight', () => 'ButtonHighlight');
jest.mock('../../infoWrapper/InfoLabelRow', () => 'InfoLabelRow');
jest.mock('../../wrapper/ModalWrapper', () => 'ModalWrapper');
jest.mock('../../wrapper/RadioListItem', () => 'RadioListItem');
jest.mock('react-native-scoped-storage', () => ({ openDocument: jest.fn() }));
jest.mock('@react-native-vector-icons/lucide/static', () => 'LucideIcons');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('FileSourceRowControl', () => {
	it('reads the folders again when the picker is opened', () => {
		let renderer!: ReturnType<typeof create>;
		act(() => {
			renderer = create(
				<FileSourceRowControl
					label="file"
					dirs={['/maps']}
				/>
			);
		});
		expect(mockRefresh).not.toHaveBeenCalled();

		act(() => renderer.root.findByType('ButtonHighlight' as never).props.onPress());

		expect(mockRefresh).toHaveBeenCalledTimes(1);
		expect(renderer.root.findByType('ModalWrapper' as never).props.visible).toBe(true);
		act(() => renderer.unmount());
	});
});
