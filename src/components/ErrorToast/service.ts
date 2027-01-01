/**
 * Bridge to the error toast queue for code that runs outside the React tree
 * (DB actions, plain async helpers) and therefore can't call useContext.
 * ErrorToastProvider registers its showError as the handler on mount.
 */
let handler: ((message: string) => void) | null = null;
const queue: string[] = [];

/** Returns the cleanup, which leaves a handler that was registered later. */
export const registerErrorToastHandler = (fn: (message: string) => void) => {
	handler = fn;
	while (queue.length) {
		fn(queue.shift()!);
	}
	return () => {
		// After a new activity, the old provider can unmount after the new one mounted.
		if (handler === fn) {
			handler = null;
		}
	};
};

export const showErrorToast = (message: string) => {
	if (handler) {
		handler(message);
	} else {
		queue.push(message);
	}
};
