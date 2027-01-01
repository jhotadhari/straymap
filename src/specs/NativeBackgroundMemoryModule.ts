/**
 * External dependencies
 */
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

/**
 * Also sends the event `backgroundMemoryLow` when Android asks background apps
 * to free memory, without being started.
 */
export interface Spec extends TurboModule {
	/**
	 * Sends the event `backgroundMemoryTimeout` after this time. JS timers stand
	 * still in the background. Replaces a timer that is running.
	 */
	startTimer(ms: number): void;
	cancelTimer(): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>('BackgroundMemoryModule');
