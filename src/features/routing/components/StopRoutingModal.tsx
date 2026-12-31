/**
 * External dependencies
 */
import { FC } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native-paper';

/**
 * Internal dependencies
 */
import ButtonHighlight from '../../../components/generic/primitives/ButtonHighlight';
import ModalWrapper from '../../../components/generic/wrapper/ModalWrapper';
import { useButtonProps } from '../../../compose/useButtonProps';
import { sharedStyles } from '../../../sharedStyles';
import type { StopRoutingChoice } from '../stopRouting';

const StopRoutingModal: FC<{
	visible: boolean;
	/** Closed without a choice. */
	onDismiss: () => void;
	onChoose: (choice: StopRoutingChoice) => void;
}> = ({ visible, onDismiss, onChoose }) => {
	const { t } = useTranslation();

	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	const { nestedIconColor: _keep, ...buttonPropsKeep } = useButtonProps({ isSuccess: true });
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	const { nestedIconColor: _remove, ...buttonPropsRemove } = useButtonProps({});
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	const { nestedIconColor: _delete, ...buttonPropsDelete } = useButtonProps({
		isDestructive: true,
	});

	if (!visible) {
		return null;
	}

	return (
		<ModalWrapper
			visible={visible}
			onDismiss={onDismiss}
			headerLabel={t('routing.stopRouting')}
			innerStyle={sharedStyles.modal}
		>
			<Text>{t('routing.stopRoutingBody')}</Text>

			{/* Stacked, the three labels don't fit side by side on a phone. */}
			<View style={styles.buttons}>
				<ButtonHighlight
					{...buttonPropsKeep}
					onPress={() => onChoose('keep')}
				>
					{t('routing.stopRoutingKeep')}
				</ButtonHighlight>

				<ButtonHighlight
					{...buttonPropsRemove}
					onPress={() => onChoose('removeFromMap')}
				>
					{t('routing.stopRoutingRemoveFromMap')}
				</ButtonHighlight>

				<ButtonHighlight
					{...buttonPropsDelete}
					onPress={() => onChoose('delete')}
				>
					{t('routing.stopRoutingDelete')}
				</ButtonHighlight>
			</View>
		</ModalWrapper>
	);
};

const styles = StyleSheet.create({
	buttons: {
		marginBottom: 40,
		gap: 16,
	},
});

export default StopRoutingModal;
