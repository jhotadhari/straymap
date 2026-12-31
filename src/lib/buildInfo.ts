let versionSuffix = '';

/** For test builds, whose entry sets it before the app is shown. */
export const setVersionSuffix = (suffix: string) => {
	versionSuffix = suffix;
};

export const getVersionSuffix = () => versionSuffix;
