/**
 * Directory import with files which can't be read.
 */

/**
 * External dependencies
 */
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create } from 'react-test-renderer';
import { readFile } from 'react-native-fs';

/**
 * Internal dependencies
 */
import useImportMutation from '../components/useImportMutation';

const mockContext = {
	importMode: 'directory',
	features: [],
	featureTimes: [],
	filename: '',
	sourceFilePath: '',
	selectedIndices: new Set<number>(),
	selectedFileUris: new Set<string>(),
	dirFiles: [] as { uri: string; name: string }[],
	dismissedRef: { current: false },
	stopRequestedRef: { current: false },
	setStep: jest.fn(),
	setBulkProgress: jest.fn(),
	setImportResults: jest.fn(),
	setImportAborted: jest.fn(),
	handleCloseImporter: jest.fn(),
};
jest.mock('../ImportContext', () => ({ useImportContext: () => mockContext }));

const mockState = {
	import: {
		fileLimit: 0,
		titleMode: 'none',
		titleRegex: '',
		tagMode: 'none',
		tagRegexes: [],
		dryRun: false,
		mergeMode: false,
		overwriteMode: 'create',
		autoCustomDate: false,
		datePatterns: [],
		keepAppActive: false,
		selectedTagIds: [],
	},
};
jest.mock('../../../store/hooks', () => ({
	useAppSelector: (selector: (state: any) => unknown) => selector(mockState),
}));

jest.mock('../../dbLoader/DBConnection', () => ({ dbConnection: {} }));
jest.mock('../../lines/db/actionsLine', () => ({
	// Writing takes a while, so a read-ahead can fail before it is awaited.
	createLines: jest.fn(() => new Promise((resolve) => setTimeout(() => resolve([]), 5))),
	updateLine: jest.fn(),
	updateLinesBatch: jest.fn(),
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const geoJson = JSON.stringify({
	type: 'Feature',
	properties: {},
	geometry: {
		type: 'LineString',
		coordinates: [
			[
				0,
				0,
			],
			[
				1,
				1,
			],
		],
	},
});

const importFiles = async (names: string[]) => {
	mockContext.dirFiles = names.map((name) => ({ uri: `file:///${name}`, name }));
	mockContext.selectedFileUris = new Set(mockContext.dirFiles.map((f) => f.uri));
	let mutation!: ReturnType<typeof useImportMutation>;
	const Probe = () => {
		mutation = useImportMutation();
		return null;
	};
	const queryClient = new QueryClient();
	await act(async () => {
		create(
			<QueryClientProvider client={queryClient}>
				<Probe />
			</QueryClientProvider>
		);
	});
	await act(async () => {
		await mutation.mutateAsync().catch(() => {});
		// React Query tells about the end in a timer of its own.
		await new Promise((resolve) => setTimeout(resolve, 10));
	});
	const results = mockContext.setImportResults.mock.calls.at(-1)?.[0] as {
		name: string;
		success: boolean;
	}[];
	queryClient.clear();
	return results.map(({ name, success }) => [name, success]);
};

beforeEach(() => {
	jest.clearAllMocks();
	mockContext.stopRequestedRef.current = false;
	(readFile as jest.Mock).mockImplementation(async (uri: string) => {
		if (uri.includes('bad')) {
			throw new Error(`can't read ${uri}`);
		}
		return geoJson;
	});
});

describe('directory import with unreadable files', () => {
	it.each([
		['first', ['bad.geojson', 'b.geojson', 'c.geojson']],
		['in the middle', ['a.geojson', 'bad.geojson', 'c.geojson']],
		['last', ['a.geojson', 'b.geojson', 'bad.geojson']],
		['twice in a row', ['a.geojson', 'bad1.geojson', 'bad2.geojson', 'd.geojson']],
	])('reports only the unreadable file, %s', async (_case, names) => {
		expect(await importFiles(names)).toEqual(
			names.map((name) => [name, !name.startsWith('bad')])
		);
	});

	it('ignores a failed read-ahead when the import is stopped before that file', async () => {
		mockContext.setBulkProgress.mockImplementation(() => {
			mockContext.stopRequestedRef.current = true;
		});
		expect(await importFiles(['a.geojson', 'bad.geojson'])).toEqual([['a.geojson', true]]);
	});
});
