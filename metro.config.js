const path = require('path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');
const { wrapWithReanimatedMetroConfig } = require('react-native-reanimated/metro-config');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const defaultConfig = getDefaultConfig(__dirname);

const { assetExts, blockList, sourceExts } = defaultConfig.resolver;

// Other checkouts of this repository. Anchored, so Metro still works inside of one.
const worktrees = path.join(__dirname, '.claude', 'worktrees') + path.sep;
const worktreesPattern = new RegExp('^' + worktrees.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&'));

const mdConfig = {
	resetCache: true,
	transformer: {
		babelTransformerPath: require.resolve('./transformer/md-transformer'),
	},
	resolver: {
		assetExts: assetExts.filter((ext) => ext !== 'md'),
		sourceExts: [...sourceExts, 'md'],
		blockList: [blockList, worktreesPattern].flat(),
	},
};

// const sqlConfig = {
//     resetCache: true,
//     transformer: {
//         babelTransformerPath: require.resolve(
//             './transformer/sql-transformer'
//         )
//     },
//     resolver: {
//         assetExts: assetExts.filter( ( ext ) => ext !== 'sql' ),
//         sourceExts: [...sourceExts, 'sql']
//     }
// };

const config = wrapWithReanimatedMetroConfig(
	mergeConfig(
		defaultConfig,
		mdConfig
		// sqlConfig
	)
);

config.resolver.sourceExts.push('sql');

module.exports = config;
