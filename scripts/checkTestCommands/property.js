const fs = require('fs');
const os = require('os');
const path = require('path');

const PROPERTY = 'straymapTestCommands';

/**
 * Where the Gradle property for test builds is switched on, or null. Command
 * line arguments of Gradle are not seen here.
 */
const findTestCommandsProperty = ({
	root = path.resolve(__dirname, '../..'),
	env = process.env,
} = {}) => {
	const variable = `ORG_GRADLE_PROJECT_${PROPERTY}`;
	if (env[variable]?.trim().toLowerCase() === 'true') {
		return variable;
	}
	const files = [
		path.join(root, 'android', 'gradle.properties'),
		path.join(env.GRADLE_USER_HOME || path.join(os.homedir(), '.gradle'), 'gradle.properties'),
	];
	const isOn = new RegExp(`^\\s*${PROPERTY}\\s*[=:\\s]\\s*true\\s*$`, 'im');
	return (
		files.find((file) => fs.existsSync(file) && isOn.test(fs.readFileSync(file, 'utf8'))) ??
		null
	);
};

module.exports = { PROPERTY, findTestCommandsProperty };
