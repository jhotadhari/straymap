/**
 * External dependencies
 */
import {
	Dispatch,
	FC,
	memo,
	ReactElement,
	ReactNode,
	SetStateAction,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Text, TextInput, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { get } from 'lodash-es';
import { openDocument } from 'react-native-scoped-storage';
import { sprintf } from 'sprintf-js';
import { IconSource } from 'react-native-paper/lib/typescript/components/Icon';
import LucideIcons from '@react-native-vector-icons/lucide/static';

/**
 * Internal dependencies
 */
import ButtonHighlight from '../primitives/ButtonHighlight';
import { OptionBase } from '../../../types';
import InfoLabelRow from '../infoWrapper/InfoLabelRow';
import ModalWrapper from '../wrapper/ModalWrapper';
import RadioListItem from '../wrapper/RadioListItem';
import LoadingIndicator from '../primitives/LoadingIndicator';
import { AbsPath } from '../../../features/dirs/types';
import useDirsInfo from '../../../features/dirs/hooks/useDirsInfo';
import dayjs from '../../../lib/dayjs';
import { logError } from '../../../lib/utils';
import { ErrorToastContext } from '../../ErrorToast/Context';
import useAsyncBusy from '../../../compose/useAsyncBusy';
import { useButtonProps } from '../../../compose/useButtonProps';
import { useTextInputTheme } from '../../../compose/useTextInputTheme';

interface OptionWithDesc extends OptionBase {
	desc?: string;
}

type OptionsByPathType = Record<string, OptionWithDesc[]>;

export type AlternativeButtonType =
	| null
	| (({
			setModalVisible,
	  }: {
			setModalVisible?: Dispatch<SetStateAction<boolean>>;
	  }) => ReactElement);

const getLabelFromUri = (uri?: `content://${string}`) => {
	if (!uri) {
		return '';
	}
	const parts = uri.split('%2F');
	return parts.length > 0 ? parts[parts.length - 1] : '';
};

const extractLabel = (a: Pick<OptionWithDesc, 'label'>) => a.label;

const Option: FC<{
	option: OptionWithDesc;
	selectedOpt: string | undefined;
	setSelectedOpt: Dispatch<SetStateAction<string | undefined>>;
	customUri: `content://${string}` | undefined;
	setCustomUri: Dispatch<SetStateAction<`content://${string}` | undefined>>;
}> = memo(({ option, selectedOpt, setSelectedOpt, customUri, setCustomUri }) => {
	const { t } = useTranslation();
	const theme = useTheme();

	const { showError } = useContext(ErrorToastContext);

	const [isPicking, runOpenDocument] = useAsyncBusy(openDocument);

	const handlePress = useCallback(() => {
		if (option.key === selectedOpt) {
			setSelectedOpt(undefined);
		} else {
			if ('custom' === option.key) {
				runOpenDocument(false)
					.then((file) => {
						setCustomUri(file.uri as `content://${string}`);
						setSelectedOpt('custom');
					})
					.catch((err) => {
						logError('FileSourceRowControl.openDocument', err);
						showError(sprintf(t('errorGeneric'), err?.message ?? String(err)));
					});
			} else {
				setCustomUri(undefined);
				setSelectedOpt(option.key);
			}
		}
	}, [
		option,
		selectedOpt,
		setSelectedOpt,
		setCustomUri,
		showError,
		t,
		runOpenDocument,
	]);

	const descExtractor = useCallback(
		(a: OptionWithDesc) =>
			'custom' === a.key
				? customUri
					? customUri.replace('content://', 'content:// ')
					: null
				: '',
		[customUri]
	);

	return (
		<RadioListItem
			opt={option}
			onPress={handlePress}
			labelNode={isPicking ? <LoadingIndicator size="small" /> : undefined}
			labelStyle={theme.fonts.bodyMedium}
			labelExtractor={extractLabel}
			descExtractor={descExtractor}
			status={option.key === selectedOpt ? 'checked' : 'unchecked'}
		/>
	);
});

const CreateNewOption: FC<{
	path: string;
	newOptionLabel?: string;
	extensions?: string[];
	selectedOpt: string | undefined;
	setSelectedOpt: Dispatch<SetStateAction<string | undefined>>;
	customUri: `content://${string}` | undefined;
	setCustomUri: Dispatch<SetStateAction<`content://${string}` | undefined>>;
}> = memo(({
	path,
	newOptionLabel,
	extensions,
	selectedOpt,
	setSelectedOpt,
	customUri,
	setCustomUri,
}) => {
	const theme = useTheme();
	const textInputTheme = useTextInputTheme();

	const [fileNameTemp, setFileNameTemp] = useState<undefined | string>(undefined);

	const getNewSelectedOptionString = useCallback(
		(filename: string) =>
			[
				path,
				filename + (extensions && extensions.length ? '.' + extensions[0] : ''),
			].join('/'),
		[path, extensions]
	);

	const { newFileNameTemp, newSelectedOpt } = useMemo(() => {
		const newFileNameTemp =
			fileNameTemp && fileNameTemp.length
				? fileNameTemp
				: dayjs().format('YYYY-MM-DDTHH-mm-ss');
		return {
			newFileNameTemp,
			newSelectedOpt: getNewSelectedOptionString(newFileNameTemp),
		};
	}, [fileNameTemp, getNewSelectedOptionString]);

	const handleChangeText = useCallback(
		(newVal: string) => {
			setFileNameTemp(newVal);
			setSelectedOpt(getNewSelectedOptionString(newVal));
		},
		[getNewSelectedOptionString, setSelectedOpt]
	);

	const labelNode = useMemo(() => {
		return (
			fileNameTemp && (
				<TextInput
					underlineColor="transparent"
					dense={true}
					theme={textInputTheme}
					onChangeText={handleChangeText}
					value={fileNameTemp}
				/>
			)
		);
	}, [
		fileNameTemp,
		handleChangeText,
		textInputTheme,
	]);

	const newOption: OptionWithDesc = useMemo(
		() => ({
			key: 'newOption',
			label: newOptionLabel ?? 'newOption',
		}),
		[newOptionLabel]
	);

	const handlePress = useCallback(() => {
		if (fileNameTemp && fileNameTemp.length) {
			setCustomUri(undefined);
			setSelectedOpt(newSelectedOpt);
		}
		if (!fileNameTemp) {
			setFileNameTemp(newFileNameTemp);
			setCustomUri(undefined);
			setSelectedOpt(newSelectedOpt);
		}
	}, [
		fileNameTemp,
		newFileNameTemp,
		newSelectedOpt,
		setCustomUri,
		setSelectedOpt,
	]);

	// Show the picked custom URI path as a description on the create-new row,
	// so the user can verify the file they selected before confirming.
	const descExtractor = useCallback(
		(a: OptionWithDesc) =>
			'newOption' === a.key
				? customUri
					? customUri.replace('content://', 'content:// ')
					: null
				: null,
		[customUri]
	);

	return (
		<RadioListItem
			opt={newOption}
			onPress={handlePress}
			labelNode={labelNode}
			labelStyle={theme.fonts.bodyMedium}
			descExtractor={descExtractor}
			labelExtractor={extractLabel}
			status={selectedOpt === newSelectedOpt ? 'checked' : 'unchecked'}
		/>
	);
});

const OptionsByPath: FC<{
	options: OptionWithDesc[];
	path: string;
	filesHeading?: string;
	noFilesHeading?: string;
	selectedOpt: string | undefined;
	setSelectedOpt: Dispatch<SetStateAction<string | undefined>>;
	customUri: `content://${string}` | undefined;
	setCustomUri: Dispatch<SetStateAction<`content://${string}` | undefined>>;
	canCreateNewOption?: boolean;
	newOptionLabel?: string;
	extensions?: string[];
}> = memo(({
	options,
	path,
	filesHeading,
	noFilesHeading,
	selectedOpt,
	setSelectedOpt,
	customUri,
	setCustomUri,
	canCreateNewOption,
	newOptionLabel,
	extensions,
}) => {
	const theme = useTheme();

	const stylePath = useMemo(
		() => (path.startsWith('/') ? theme.fonts.bodySmall : undefined),
		[path, theme]
	);

	return (
		<View style={styles.optionsByPathWrapper}>
			{options.length === 0 && <Text>{noFilesHeading || ''}:</Text>}
			{options.length > 0 && path.startsWith('/') && <Text>{filesHeading || ''}:</Text>}
			<Text style={stylePath}>{path}</Text>
			{options.map((option) => (
				<Option
					key={option.key}
					option={option}
					selectedOpt={selectedOpt}
					setSelectedOpt={setSelectedOpt}
					customUri={customUri}
					setCustomUri={setCustomUri}
				/>
			))}

			{canCreateNewOption && (
				<CreateNewOption
					path={path}
					selectedOpt={selectedOpt}
					setSelectedOpt={setSelectedOpt}
					customUri={customUri}
					setCustomUri={setCustomUri}
					extensions={extensions}
					newOptionLabel={newOptionLabel}
				/>
			)}
		</View>
	);
});

const FileSourceRowControl: FC<{
	filePattern?: RegExp;
	extensions?: string[];
	dirs?: AbsPath[];
	value?: string;
	onSelect?: (newValue?: string | undefined) => void;
	onModalDismiss?: (newValue?: string | undefined) => void;
	label: string;
	header?: string;
	Info?: ReactNode | string;
	After?: ReactNode;
	filesHeading?: string;
	noFilesHeading?: string;
	dismissModalOnSelect?: boolean;
	canCreateNewOption?: boolean;
	hasCustom?: boolean;
	initialOptionsByPath?: OptionsByPathType;
	AlternativeButton?: AlternativeButtonType;
	anchorButtonIcon?: IconSource;
	anchorButtonStyle?: StyleProp<ViewStyle>;
	warningIfUnset?: boolean;
	styleContent?: ViewStyle;
	newOptionLabel?: string;
}> = memo(({
	filePattern,
	extensions,
	dirs,
	value,
	onSelect,
	onModalDismiss,
	label,
	header,
	Info,
	After,
	filesHeading,
	noFilesHeading,
	dismissModalOnSelect,
	canCreateNewOption,
	hasCustom,
	initialOptionsByPath = {},
	AlternativeButton = null,
	anchorButtonIcon: anchorButtonIcon_,
	anchorButtonStyle,
	warningIfUnset,
	styleContent,
	newOptionLabel,
}) => {
	const { t } = useTranslation();
	const theme = useTheme();
	const [modalVisible, setModalVisible] = useState(false);

	const {
		dirsInfo,
		isLoading: dirsInfoLoading,
		refresh,
	} = useDirsInfo({
		navDirs: dirs || [],
		extensions,
		recursive: true,
	});

	// Read the folders again, so that files added while the app runs are listed.
	const handleOpenModal = useCallback(() => {
		refresh();
		setModalVisible(true);
	}, [refresh]);

	const [optionsByPath, setOptionsByPath] = useState<OptionsByPathType>({});

	// Keep initialOptionsByPath in a ref so the effect below doesn't loop
	// when the caller relies on the default {} — a new object reference on
	// every render.
	const initialOptionsByPathRef = useRef(initialOptionsByPath);
	initialOptionsByPathRef.current = initialOptionsByPath;

	useEffect(() => {
		let newOptionsByPath = { ...initialOptionsByPathRef.current };
		if (dirsInfo) {
			Object.keys(dirsInfo).map((key) => {
				const dirInfo = dirsInfo[key];
				newOptionsByPath = {
					...newOptionsByPath,
					[key]:
						dirInfo && dirInfo?.navChildren
							? [...dirInfo.navChildren]
									.filter(
										(child) =>
											child.isFile &&
											child.canRead &&
											(filePattern ? filePattern.test(child.name) : true)
									)
									.map((child) => {
										const nameArr = child.name.split('/');
										return {
											key: child.name,
											label: nameArr
												.slice(-(child.depth ? child.depth + 1 : 1))
												.join('/'),
										};
									})
							: [],
				};
			});
		}
		if (hasCustom) {
			newOptionsByPath = {
				...newOptionsByPath,
				['']: [
					{
						key: 'custom',
						label: t('custom'),
					},
				],
			};
		}

		setOptionsByPath(newOptionsByPath);
	}, [
		dirsInfo,
		filePattern,
		hasCustom,
		t,
		// initialOptionsByPath intentionally omitted — read via ref above
		// to avoid infinite loop from default {} creating a new reference
		// every render.
	]);

	const getInitialSelectedOpt = useCallback(() => {
		if (value) {
			const opt = Object.values(optionsByPath)
				.flat()
				.find((opt) => opt.key === value);
			return opt
				? get(opt, 'key')
				: hasCustom && (value as string).startsWith('content://')
					? 'custom'
					: undefined;
		} else {
			return undefined;
		}
	}, [
		value,
		optionsByPath,
		hasCustom,
	]);

	const [selectedOpt, setSelectedOpt] = useState<undefined | string>(undefined);

	const [customUri, setCustomUri] = useState<undefined | `content://${string}`>(
		value?.startsWith('content://') ? (value as `content://${string}`) : undefined
	);

	useEffect(() => {
		if (undefined === selectedOpt) {
			setSelectedOpt(getInitialSelectedOpt());
		}
	}, [
		optionsByPath,
		getInitialSelectedOpt,
		selectedOpt,
	]);

	const dismissModal = useCallback(() => {
		if (selectedOpt && onModalDismiss) {
			onModalDismiss(
				selectedOpt === 'custom' && undefined !== customUri ? customUri : selectedOpt
			);
		}
		setModalVisible(false);
	}, [
		selectedOpt,
		customUri,
		onModalDismiss,
	]);

	const onSelectRef = useRef(onSelect);
	onSelectRef.current = onSelect;

	useEffect(() => {
		if (selectedOpt && onSelectRef.current) {
			onSelectRef.current(selectedOpt === 'custom' && undefined !== customUri ? customUri : selectedOpt);
		}
		if (selectedOpt && dismissModalOnSelect) {
			dismissModal();
		}
	}, [
		selectedOpt,
		customUri,
		dismissModal,
		dismissModalOnSelect,
	]);

	const buttonLabel = useMemo(() => {
		if ('custom' === selectedOpt) {
			return getLabelFromUri(customUri);
		}
		if (!selectedOpt) {
			return 'selectedNone';
		}

		let fallback = '';
		if (canCreateNewOption) {
			const selectedOptParts = selectedOpt.split('/');
			if (selectedOptParts.length > 0) {
				fallback = selectedOptParts[selectedOptParts.length - 1];
			}
		}

		return get(
			Object.values(optionsByPath)
				.flat()
				.find((opt) => opt.key === selectedOpt),
			'label',
			fallback
		);
	}, [
		selectedOpt,
		canCreateNewOption,
		customUri,
		optionsByPath,
	]);

	const anchorButtonIcon = useMemo(() => {
		if (anchorButtonIcon_) {
			return anchorButtonIcon_;
		}
		if (warningIfUnset && !selectedOpt) {
			return () => (
				<LucideIcons
					size={20}
					color={theme.colors.error}
					name="triangle-alert"
				/>
			);
		}
	}, [
		anchorButtonIcon_,
		warningIfUnset,
		theme,
		selectedOpt,
	]);

	const buttonProps = useButtonProps({});

	const { style: buttonPropsStyle, ...restButtonProps } = buttonProps;

	const styleActionsRow = useMemo(() => [styles.actionsRow, styleContent], [styleContent]);

	const styleButton = useMemo(
		() => [buttonPropsStyle, anchorButtonStyle],
		[buttonPropsStyle, anchorButtonStyle]
	);

	const optionsPaths = useMemo(() => Object.keys(optionsByPath), [optionsByPath]);

	return (
		<InfoLabelRow
			label={label}
			Info={Info}
		>
			<ModalWrapper
				visible={modalVisible}
				backgroundBlur={false}
				onDismiss={dismissModal}
				headerLabel={header || label}
			>
				{optionsPaths.map((path) => (
					<OptionsByPath
						key={path}
						options={optionsByPath[path]}
						path={path}
						filesHeading={filesHeading}
						noFilesHeading={noFilesHeading}
						selectedOpt={selectedOpt}
						setSelectedOpt={setSelectedOpt}
						customUri={customUri}
						setCustomUri={setCustomUri}
						canCreateNewOption={canCreateNewOption}
						newOptionLabel={newOptionLabel}
						extensions={extensions}
					/>
				))}
			</ModalWrapper>

			<View style={styleActionsRow}>
				{!AlternativeButton && !dirsInfoLoading && (
					<ButtonHighlight
						{...restButtonProps}
						style={styleButton}
						icon={anchorButtonIcon}
						onPress={handleOpenModal}
					>
						{t(buttonLabel)}
					</ButtonHighlight>
				)}

				{!AlternativeButton && dirsInfoLoading && <LoadingIndicator />}

				{!!AlternativeButton && <AlternativeButton setModalVisible={setModalVisible} />}

				{!!After && !dirsInfoLoading && After}
			</View>
		</InfoLabelRow>
	);
});

const styles = StyleSheet.create({
	optionsByPathWrapper: { marginBottom: 18 },
	okButton: { marginTop: 10, marginBottom: 40 },
	actionsRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		flexWrap: 'wrap',
	},
	triggerButton: { marginTop: 3 },
});

export default FileSourceRowControl;
