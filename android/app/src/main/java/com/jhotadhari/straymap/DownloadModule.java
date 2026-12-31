package com.jhotadhari.straymap;

import android.content.Context;
import android.content.Intent;
import android.net.ConnectivityManager;

import androidx.annotation.NonNull;

import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.bridge.WritableNativeArray;
import com.facebook.react.bridge.WritableNativeMap;
import com.facebook.react.module.annotations.ReactModule;
import com.jhotadhari.straymap.download.DownloadException;
import com.jhotadhari.straymap.download.FileDownloader;
import com.jhotadhari.straymap.download.Unpacker;

import java.io.File;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Downloads and unpacks files off the JS thread, one after the other. The notification is updated
 * here, because JS timers don't run while the app is in the background.
 */
@ReactModule(name = DownloadModule.NAME)
public class DownloadModule extends NativeDownloadModuleSpec {

	public static final String NAME = "DownloadModule";

	private final ExecutorService executor = Executors.newSingleThreadExecutor();
	private final Map<String, AtomicBoolean> cancelFlags = new ConcurrentHashMap<>();
	/** done and total in bytes */
	private final Map<String, long[]> progresses = new ConcurrentHashMap<>();
	private final FileDownloader.Space space = dir -> usableSpace(dir);

	public DownloadModule(ReactApplicationContext reactContext) {
		super(reactContext);
	}

	@NonNull
	@Override
	public String getName() {
		return NAME;
	}

	@Override
	public void invalidate() {
		for (AtomicBoolean flag : cancelFlags.values()) {
			flag.set(true);
		}
		executor.shutdown();
		super.invalidate();
	}

	@ReactMethod
	public void download(String id, String url, String target, double taskId, ReadableArray redirectHosts,
			Promise promise) {
		if (!url.startsWith("https://")) {
			promise.reject(DownloadException.Code.HTTP.name(), "Only https addresses");
			return;
		}
		Set<String> hosts = new HashSet<>();
		for (int i = 0; i < redirectHosts.size(); i++) {
			hosts.add(redirectHosts.getString(i));
		}
		run(id, taskId, promise, (progress, cancelled) -> {
			new FileDownloader(space, hosts).download(url, new File(target), progress, cancelled);
			promise.resolve(true);
		});
	}

	@ReactMethod
	public void unpack(String id, String zip, String destDir, double taskId, Promise promise) {
		run(id, taskId, promise, (progress, cancelled) -> {
			List<File> files = new Unpacker(space).unpack(new File(zip), new File(destDir), progress, cancelled);
			WritableArray paths = new WritableNativeArray();
			for (File file : files) {
				paths.pushString(file.getAbsolutePath());
			}
			promise.resolve(paths);
		});
	}

	@ReactMethod
	public void cancel(String id) {
		AtomicBoolean flag = cancelFlags.get(id);
		if (flag != null) {
			flag.set(true);
		}
	}

	@ReactMethod
	public void getProgress(String id, Promise promise) {
		long[] progress = progresses.get(id);
		if (progress == null) {
			promise.resolve(null);
			return;
		}
		WritableMap map = new WritableNativeMap();
		map.putDouble("done", progress[0]);
		map.putDouble("total", progress[1]);
		promise.resolve(map);
	}

	@ReactMethod
	public void deleteDownload(String target, boolean isZip, Promise promise) {
		// On the executor, so that a cancelled download has stopped writing.
		executor.execute(() -> {
			File file = new File(target);
			FileDownloader.deletePartFiles(file);
			// Otherwise the target is a file that was there before, for an update.
			if (isZip && file.exists()) {
				Unpacker.deleteTempFiles(file, file.getParentFile());
				file.delete();
			}
			promise.resolve(true);
		});
	}

	@ReactMethod
	public void getUsableSpace(String dir, Promise promise) {
		promise.resolve((double) usableSpace(new File(dir)));
	}

	@ReactMethod
	public void isNetworkMetered(Promise promise) {
		ConnectivityManager manager = (ConnectivityManager) getReactApplicationContext()
				.getSystemService(Context.CONNECTIVITY_SERVICE);
		// Unknown: better ask.
		promise.resolve(manager == null || manager.isActiveNetworkMetered());
	}

	private interface Job {
		void run(FileDownloader.Progress progress, AtomicBoolean cancelled) throws DownloadException;
	}

	private void run(String id, double taskId, Promise promise, Job job) {
		AtomicBoolean cancelled = new AtomicBoolean(false);
		cancelFlags.put(id, cancelled);
		executor.execute(() -> {
			try {
				job.run((done, total) -> {
					progresses.put(id, new long[] { done, total });
					updateNotification((int) taskId, done, total);
				}, cancelled);
			} catch (DownloadException e) {
				promise.reject(e.code.name(), e.getMessage(), e);
			} catch (Exception e) {
				promise.reject(DownloadException.Code.FILE.name(), e.getMessage(), e);
			} finally {
				cancelFlags.remove(id, cancelled);
				progresses.remove(id);
			}
		});
	}

	private void updateNotification(int taskId, long done, long total) {
		BackgroundTaskService.TaskInfo task = BackgroundTaskService.tasks.get(taskId);
		if (task == null || total <= 0) {
			return;
		}
		int percent = (int) (done * 100 / total);
		if (percent == task.getProgress()) {
			return;
		}
		task.setProgress(percent);
		try {
			Intent intent = new Intent(getReactApplicationContext(), BackgroundTaskService.class);
			getReactApplicationContext().startForegroundService(intent);
		} catch (Exception ignored) {
			// Only the notification is behind then.
		}
	}

	/** Also for folders that don't exist yet. */
	private static long usableSpace(File dir) {
		File existing = dir;
		while (existing != null && !existing.exists()) {
			existing = existing.getParentFile();
		}
		return existing == null ? 0 : existing.getUsableSpace();
	}
}
