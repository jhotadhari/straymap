/**
 * External dependencies
 */
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import type { MapHandleRegistry } from 'react-native-mapsforge-vtm';

/**
 * Internal dependencies
 */
import useWireMapHandle from '../useWireMapHandle';

// The real registry: jest.setup.js replaces the library with a stub.
jest.mock(
	'../../../node_modules/react-native-mapsforge-vtm/src/NativeModules/NativeMapContainer',
	() => ({ __esModule: true, default: {} })
);
const { createMapHandleRegistry } = jest.requireActual(
	'../../../node_modules/react-native-mapsforge-vtm/src/compose/createMapHandle'
) as { createMapHandleRegistry: () => MapHandleRegistry };

const Surface = ({ registry, handle }: { registry: MapHandleRegistry; handle: number | null }) => {
	useWireMapHandle(registry, handle);
	return null;
};

const mount = (registry: MapHandleRegistry, handle: number) => {
	let tree!: renderer.ReactTestRenderer;
	act(() => {
		tree = renderer.create(
			<Surface
				registry={registry}
				handle={null}
			/>
		);
	});
	act(() => {
		tree.update(
			<Surface
				registry={registry}
				handle={handle}
			/>
		);
	});
	return tree;
};

describe('useWireMapHandle', () => {
	it('keeps the handle of a new surface when the old one unmounts later', () => {
		const registry = createMapHandleRegistry();
		const oldTree = mount(registry, 1);
		mount(registry, 2);
		const current = registry.getHandle();

		act(() => oldTree.unmount());

		expect(registry.getHandle()).toBe(current);
	});

	it('releases the handle with its surface', () => {
		const registry = createMapHandleRegistry();
		const tree = mount(registry, 1);

		act(() => tree.unmount());

		expect(registry.getHandle()).toBeNull();
	});
});
