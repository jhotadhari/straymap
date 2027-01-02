package com.jhotadhari.straymap;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

import com.facebook.react.ReactApplication;
import com.facebook.react.ReactHost;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.WritableMap;

/**
 * Test builds only, see build.gradle: takes a command without pausing the app,
 * as a link would. The manifest lets only senders with the permission DUMP
 * reach it, which adb has and normal apps don't.
 *
 * <pre>
 * adb shell am broadcast -a com.jhotadhari.straymap.TEST_COMMAND \
 *     -p com.jhotadhari.straymap --es url 'straymaptest://state?n=1'
 * </pre>
 */
public class TestCommandReceiver extends BroadcastReceiver {

	private static final String TAG = "TestCommandReceiver";
	private static final String ACTION = "com.jhotadhari.straymap.TEST_COMMAND";

	@Override
	public void onReceive( Context context, Intent intent ) {
		String url = intent.getStringExtra( "url" );
		if ( ! ACTION.equals( intent.getAction() ) || url == null || ! url.startsWith( "straymaptest://" ) ) {
			Log.w( TAG, "ignored: no command" );
			return;
		}

		ReactHost host = ( (ReactApplication) context.getApplicationContext() ).getReactHost();
		ReactContext reactContext = host == null ? null : host.getCurrentReactContext();
		if ( reactContext == null || ! reactContext.hasActiveReactInstance() ) {
			Log.w( TAG, "ignored: the app is not ready" );
			return;
		}

		// The event of React Native's Linking, so the links and this share one handler.
		WritableMap event = Arguments.createMap();
		event.putString( "url", url );
		reactContext.emitDeviceEvent( "url", event );
	}
}
