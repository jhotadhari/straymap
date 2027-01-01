package com.jhotadhari.straymap;

import android.content.ComponentCallbacks2;
import android.content.res.Configuration;
import android.os.Handler;
import android.os.Looper;

import androidx.annotation.NonNull;

import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.module.annotations.ReactModule;

/**
 * Tells JS when to free the memory of the map in the background: when Android asks for it (React
 * Native sends its "memoryWarning" only on iOS), and after a time, because JS timers stand still
 * there.
 */
@ReactModule(name = BackgroundMemoryModule.NAME)
public class BackgroundMemoryModule extends NativeBackgroundMemoryModuleSpec implements ComponentCallbacks2 {

	public static final String NAME = "BackgroundMemoryModule";

	private static final String EVENT_LOW = "backgroundMemoryLow";
	private static final String EVENT_TIMEOUT = "backgroundMemoryTimeout";

	private final Handler handler = new Handler(Looper.getMainLooper());
	private final Runnable onTimeout = () -> emit(EVENT_TIMEOUT);

	public BackgroundMemoryModule(ReactApplicationContext reactContext) {
		super(reactContext);
	}

	@NonNull
	@Override
	public String getName() {
		return NAME;
	}

	@Override
	public void initialize() {
		super.initialize();
		getReactApplicationContext().registerComponentCallbacks(this);
	}

	@Override
	public void invalidate() {
		handler.removeCallbacksAndMessages(null);
		getReactApplicationContext().unregisterComponentCallbacks(this);
		super.invalidate();
	}

	/** A recording holds a wake lock, so this is on time while the screen is off. */
	@ReactMethod
	public void startTimer(double ms) {
		handler.removeCallbacks(onTimeout);
		handler.postDelayed(onTimeout, (long) ms);
	}

	@ReactMethod
	public void cancelTimer() {
		handler.removeCallbacks(onTimeout);
	}

	@Override
	public void onTrimMemory(int level) {
		if (isLow(level)) {
			emit(EVENT_LOW);
		}
	}

	/**
	 * TRIM_MEMORY_UI_HIDDEN only says that the app went to the background, and the levels below it
	 * are for visible apps.
	 */
	static boolean isLow(int level) {
		return level >= TRIM_MEMORY_BACKGROUND;
	}

	@Override
	public void onLowMemory() {
		emit(EVENT_LOW);
	}

	@Override
	public void onConfigurationChanged(@NonNull Configuration newConfig) {}

	private void emit(String event) {
		ReactApplicationContext context = getReactApplicationContext();
		if (context.hasActiveReactInstance()) {
			context.emitDeviceEvent(event);
		}
	}
}
