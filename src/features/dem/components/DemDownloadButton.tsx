/**
 * External dependencies
 */
import { FC, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

/**
 * Internal dependencies
 */
import ButtonHighlight from '../../../components/generic/primitives/ButtonHighlight';
import ModalWrapper from '../../../components/generic/wrapper/ModalWrapper';
import { useButtonProps } from '../../../compose/useButtonProps';
import DemDownload from './DemDownload';

const DemDownloadButton: FC = () => {
	const { t } = useTranslation();
	const buttonProps = useButtonProps({});
	const [isOpen, setIsOpen] = useState(false);

	return (
		<View style={styles.button}>
			<ButtonHighlight
				{...buttonProps}
				icon="download"
				onPress={() => setIsOpen(true)}
			>
				{t('dem.title')}
			</ButtonHighlight>
			{isOpen && (
				<ModalWrapper
					visible={true}
					onDismiss={() => setIsOpen(false)}
					headerLabel={t('dem.title')}
				>
					<DemDownload />
				</ModalWrapper>
			)}
		</View>
	);
};

const styles = StyleSheet.create({
	button: { alignItems: 'flex-start', marginVertical: 4 },
});

export default DemDownloadButton;
