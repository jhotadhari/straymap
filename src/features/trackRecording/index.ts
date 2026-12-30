/**
 * Internal dependencies
 */
import type { RootState } from '../../store/store';
import { initializeFromStorage } from './connectStorage';
import { selectInitialized, selectIsRecording, selectTrackLineId } from './selectors';
import { onSetDbPath } from './slice';
import de from './assets/i18n/de.json';
import en from './assets/i18n/en.json';
import es from './assets/i18n/es.json';
import pt from './assets/i18n/pt.json';
import trackingWidgets from './dashboardWidgets/trackingStats';
import TrackRecordingMapView from './mapComponents/TrackRecordingMapView';
import trackingDrawerItem from './drawerPanels/trackingDrawerItem';
import ResumeRecordingPrompt from './appOverlays/ResumeRecordingPrompt';

export default {
	selectInitialized,
	initializeFromStorage,
	onSetDbPath,
	translation: {
		de,
		en,
		es,
		pt,
	},
	modes: ['trackRecording'],
	selectActiveModes: (state: RootState) => (selectIsRecording(state) ? ['trackRecording'] : []),
	systemTagLabels: ['recorded'],
	selectSystemLineIds: (state: RootState) => {
		const id = selectTrackLineId(state);
		return { trackRecording: id ?? null };
	},
	dashboardWidgets: trackingWidgets,
	mapComponents: [
		{
			key: 'trackRecordingMapView',
			Component: TrackRecordingMapView,
			priority: 310,
		},
	],
	appOverlays: [
		{
			key: 'resumeRecordingPrompt',
			Component: ResumeRecordingPrompt,
			priority: 1100,
		},
	],
	drawerPanels: [trackingDrawerItem],
};
