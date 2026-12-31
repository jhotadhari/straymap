/**
 * A normal build starts at index.js and must never reach the test commands.
 * `yarn checkTestCommands` checks the same in the built bundles.
 */

/**
 * External dependencies
 */
import fs from 'fs';
import path from 'path';

const root = path.resolve(__dirname, '../../..');

const sourceFiles = (dir: string): string[] =>
	fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			return ['__tests__', 'testCommands'].includes(entry.name) ? [] : sourceFiles(full);
		}
		return /\.(js|jsx|ts|tsx)$/.test(entry.name) ? [full] : [];
	});

it('nothing of the app imports the test commands', () => {
	const importing = [path.join(root, 'index.js'), ...sourceFiles(path.join(root, 'src'))].filter(
		(file) => /['"][./]+[^'"]*testCommands[^'"]*['"]/i.test(fs.readFileSync(file, 'utf8'))
	);
	expect(importing).toEqual([]);
});
