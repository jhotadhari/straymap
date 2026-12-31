/**
 * External dependencies
 */
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

/**
 * Internal dependencies
 */
import ListItemModalControl from '../../../../components/generic/wrapper/ListItemModalControl';
import NumericRowControl from '../../../../components/generic/controls/NumericRowControl';
import ToggleRowControl from '../../../../components/generic/controls/ToggleRowControl';
import useMapsforgeGeneralDraft from '../../hooks/useMapsforgeGeneralDraft';

const validateTimeout = (val: number) => val >= 1 && val <= 60;

/** What happens with the map's memory while the app is in the background. */
const BackgroundMemoryControl = () => {
	const { t } = useTranslation();

	const { draft, updateDraft, saveDraft } = useMapsforgeGeneralDraft();

	const handlePrune = useCallback(
		() => updateDraft({ backgroundPrune: !draft.backgroundPrune }),
		[updateDraft, draft.backgroundPrune]
	);
	const handleTimeout = useCallback(
		(backgroundPruneTimeoutMin: number) => updateDraft({ backgroundPruneTimeoutMin }),
		[updateDraft]
	);

	return (
		<ListItemModalControl
			anchorLabel={t('baseMap.backgroundMemory')}
			anchorIcon="memory"
			header={t('baseMap.backgroundMemory')}
			afterDismiss={saveDraft}
		>
			<View style={styles.gap}>
				<ToggleRowControl
					label={t('baseMap.backgroundPrune')}
					value={draft.backgroundPrune}
					onToggle={handlePrune}
					Info={t('baseMap.hint.backgroundPrune')}
				/>

				<NumericRowControl
					label={t('baseMap.backgroundPruneTimeoutMin')}
					numType={'int'}
					value={draft.backgroundPruneTimeoutMin}
					onUpdate={handleTimeout}
					validate={validateTimeout}
					Info={t('baseMap.hint.backgroundPruneTimeoutMin')}
				/>
			</View>
		</ListItemModalControl>
	);
};

const styles = StyleSheet.create({
	gap: { gap: 24 },
});

export default BackgroundMemoryControl;
