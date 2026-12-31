/**
 * Internal dependencies
 */
import { AppFeature } from '../types';
import appearance from './appearance';
import baseMap from './baseMap';
import dashboard from './dashboard';
import dbLoader from './dbLoader';
import dem from './dem';
import dirs from './dirs';
import drawers from './drawers';
import downloads from './downloads';
import bottomDrawer from './bottomDrawer';
import chart from './chart';
import general from './general';
import importFeature from './import';
import lang from './lang';
import lines from './lines';
import mapContextMenu from './mapContextMenu';
import measure from './measure';
import onlineAccess from './onlineAccess';
import routing from './routing';
import gnss from './gnss';
import trackRecording from './trackRecording';
import lineFollow from './lineFollow';
import ui from './ui';
import updater from './updater';
import view3d from './view3d';
import { featureRegistry } from './FeatureRegistry';

const features = {
	appearance,
	baseMap,
	dashboard,
	dbLoader,
	dem,
	dirs,
	drawers,
	downloads,
	bottomDrawer,
	chart,
	general,
	import: importFeature,
	lang,
	lines,
	mapContextMenu,
	measure,
	onlineAccess,
	routing,
	ui,
	updater,
	gnss,
	trackRecording,
	lineFollow,
	view3d,
} as { [featureKey: string]: AppFeature };

// Populate the registry so consumers can discover extension points.
featureRegistry.registerAll(features);

export default features;
