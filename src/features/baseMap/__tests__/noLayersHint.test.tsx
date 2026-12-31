/**
 * The start dialog offers the Elevate theme with the first map.
 */

/**
 * External dependencies
 */
import React from 'react';
import { act, create } from 'react-test-renderer';

/**
 * Internal dependencies
 */
import NoLayersHintModal from '../mapComponents/BaseMap/NoLayersHintModal';

jest.mock('react-native-paper', () => ({ Text: 'Text', Checkbox: { Item: 'CheckboxItem' } }));
jest.mock('../../../store/hooks', () => ({
	useAppDispatch: () => jest.fn(),
	useAppSelector: () => undefined,
}));
jest.mock('../slice', () => ({}));
jest.mock('../utils', () => ({}));
jest.mock('../../drawers/selectors', () => ({}));
jest.mock('../../drawers/hooks/useActivateDrawerItem', () => ({
	__esModule: true,
	default: () => jest.fn(),
}));
jest.mock('../../ui/slice', () => ({}));
jest.mock('../../../components/generic/wrapper/ModalWrapper', () => 'ModalWrapper');
jest.mock('../../../components/generic/primitives/ButtonHighlight', () => 'ButtonHighlight');
jest.mock('../../../components/generic/infoWrapper/InfoLabelRow', () => 'InfoLabelRow');
jest.mock('../../../compose/useButtonProps', () => ({ useButtonProps: () => ({}) }));
jest.mock('../components/downloads/MapDownloadButtons', () => 'MapDownloadButtons');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('NoLayersHintModal', () => {
	it('has the tick on, and passes it on to the list', () => {
		let renderer!: ReturnType<typeof create>;
		act(() => {
			renderer = create(<NoLayersHintModal layersLength={0} />);
		});
		const find = (type: string) => renderer.root.findByType(type as never).props;

		expect(find('CheckboxItem').status).toBe('checked');
		expect(find('MapDownloadButtons').withTheme).toBe(true);

		act(() => find('CheckboxItem').onPress());

		expect(find('CheckboxItem').status).toBe('unchecked');
		expect(find('MapDownloadButtons').withTheme).toBe(false);
		act(() => renderer.unmount());
	});
});
