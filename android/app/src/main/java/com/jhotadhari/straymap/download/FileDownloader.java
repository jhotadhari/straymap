package com.jhotadhari.straymap.download;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLConnection;
import java.util.Collections;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Downloads a URL into "target.part" and renames it when it is complete. A broken download is
 * continued by the next call, if the server told a validator for the file.
 */
public class FileDownloader {

	public interface Progress {
		/** total is -1 if unknown. */
		void onProgress(long done, long total);
	}

	public interface Space {
		long usableBytes(File dir);
	}

	private static final int TIMEOUT_MS = 30_000;
	private static final int MAX_REDIRECTS = 3;
	private static final int BUFFER_SIZE = 64 * 1024;
	private static final Pattern CONTENT_RANGE = Pattern.compile("bytes (\\d+)-(\\d+)/(\\d+|\\*)");
	private static final Pattern UNSATISFIED_RANGE = Pattern.compile("bytes \\*/(\\d+)");

	private final Space space;

	/** Besides the host of the address. */
	private final Set<String> redirectHosts;

	public FileDownloader(Space space) {
		this(space, Collections.<String>emptySet());
	}

	public FileDownloader(Space space, Set<String> redirectHosts) {
		this.space = space;
		this.redirectHosts = redirectHosts;
	}

	public static void deletePartFiles(File target) {
		partFile(target).delete();
		metaFile(target).delete();
	}

	public void download(String url, File target, Progress progress, AtomicBoolean cancelled)
			throws DownloadException {
		File parent = target.getAbsoluteFile().getParentFile();
		if (!parent.isDirectory() && !parent.mkdirs() && !parent.isDirectory()) {
			throw new DownloadException(DownloadException.Code.FILE, "Cannot create folder");
		}
		// The second attempt is without a range, after the part file turned out to be useless.
		if (!attempt(url, target, parent, progress, cancelled)) {
			deletePartFiles(target);
			if (!attempt(url, target, parent, progress, cancelled)) {
				throw new DownloadException(DownloadException.Code.HTTP, "Unexpected range response");
			}
		}
	}

	/** Returns false if the part file does not fit and the download has to start over. */
	private boolean attempt(String url, File target, File parent, Progress progress,
			AtomicBoolean cancelled) throws DownloadException {
		checkCancelled(cancelled);
		File part = partFile(target);
		String validator = readValidator(metaFile(target));
		long offset = validator != null ? part.length() : 0;

		HttpURLConnection connection = null;
		try {
			connection = connect(url, offset, validator);
			int status = connection.getResponseCode();

			if (status == 416 && offset > 0) {
				Matcher range = match(UNSATISFIED_RANGE, connection.getHeaderField("Content-Range"));
				if (range == null || parseLength(range.group(1)) != offset) {
					return false;
				}
				finish(target);
				progress.onProgress(offset, offset);
				return true;
			}

			long total;
			boolean append = false;
			if (status == 206 && offset > 0) {
				Matcher range = match(CONTENT_RANGE, connection.getHeaderField("Content-Range"));
				if (range == null || parseLength(range.group(1)) != offset) {
					return false;
				}
				append = true;
				if (range.group(3).equals("*")) {
					total = parseLength(range.group(2)) + 1;
				} else {
					total = parseLength(range.group(3));
				}
			} else if (status == 200) {
				total = parseLength(connection.getHeaderField("Content-Length"));
			} else {
				throw new DownloadException(DownloadException.Code.HTTP, "HTTP status " + status);
			}

			// When starting over, the space of the old part file becomes free.
			long reusable = append ? 0 : part.length();
			long needed = append ? total - offset : total - reusable;
			if (total >= 0 && needed > 0 && space.usableBytes(parent) < needed) {
				throw new DownloadException(DownloadException.Code.NO_SPACE, "Not enough space");
			}

			InputStream in = connection.getInputStream();
			try {
				checkCancelled(cancelled);
				if (!append) {
					startPart(target, validatorOf(connection));
				}
				long done = copy(in, part, append, total, parent, progress, cancelled);
				if (total >= 0 && done < total) {
					throw new DownloadException(DownloadException.Code.NETWORK, "Download incomplete");
				}
				if (total >= 0 && done > total) {
					deletePartFiles(target);
					throw new DownloadException(DownloadException.Code.NETWORK, "Too much data");
				}
				finish(target);
				progress.onProgress(done, total);
				return true;
			} finally {
				close(in);
			}
		} catch (DownloadException e) {
			throw e;
		} catch (IOException e) {
			throw new DownloadException(DownloadException.Code.NETWORK, "Network error", e);
		} finally {
			if (connection != null) {
				connection.disconnect();
			}
		}
	}

	private HttpURLConnection connect(String address, long offset, String validator)
			throws IOException {
		URL url = new URL(address);
		for (int redirects = 0; ; redirects++) {
			URLConnection opened = url.openConnection();
			if (!(opened instanceof HttpURLConnection)) {
				throw new DownloadException(DownloadException.Code.HTTP, "Not an HTTP address");
			}
			HttpURLConnection connection = (HttpURLConnection) opened;
			connection.setInstanceFollowRedirects(false);
			connection.setConnectTimeout(TIMEOUT_MS);
			connection.setReadTimeout(TIMEOUT_MS);
			connection.setRequestProperty("User-Agent", "Straymap");
			connection.setRequestProperty("Accept-Encoding", "identity");
			if (offset > 0) {
				connection.setRequestProperty("Range", "bytes=" + offset + "-");
				connection.setRequestProperty("If-Range", validator);
			}
			int status = connection.getResponseCode();
			if (status != 301 && status != 302 && status != 303 && status != 307 && status != 308) {
				return connection;
			}
			String location = connection.getHeaderField("Location");
			connection.disconnect();
			if (location == null || redirects >= MAX_REDIRECTS) {
				throw new DownloadException(DownloadException.Code.HTTP, "Bad redirect");
			}
			URL next = new URL(url, location);
			if (!next.getProtocol().equalsIgnoreCase(url.getProtocol())
					|| !(next.getHost().equalsIgnoreCase(url.getHost())
							|| redirectHosts.contains(next.getHost().toLowerCase(Locale.ROOT)))) {
				throw new DownloadException(DownloadException.Code.HTTP, "Redirect to another server");
			}
			url = next;
		}
	}

	/** Writes the response body to the part file and returns the size of the part file. */
	private long copy(InputStream in, File part, boolean append, long total, File parent,
			Progress progress, AtomicBoolean cancelled) throws IOException {
		long done = append ? part.length() : 0;
		ProgressLimiter limiter = new ProgressLimiter(progress);
		byte[] buffer = new byte[BUFFER_SIZE];
		OutputStream out;
		try {
			out = new FileOutputStream(part, append);
		} catch (IOException e) {
			throw writeFailure(space, parent, e);
		}
		try {
			while (true) {
				checkCancelled(cancelled);
				// A read error is a network error, it is handled by the caller.
				int count = in.read(buffer);
				if (count == -1) {
					break;
				}
				try {
					out.write(buffer, 0, count);
				} catch (IOException e) {
					throw writeFailure(space, parent, e);
				}
				done += count;
				limiter.update(done, total);
			}
			try {
				out.close();
			} catch (IOException e) {
				throw writeFailure(space, parent, e);
			}
		} finally {
			close(out);
		}
		return done;
	}

	private void startPart(File target, String validator) throws DownloadException {
		File meta = metaFile(target);
		// The old validator must never belong to new data.
		if (meta.exists() && !meta.delete()) {
			throw new DownloadException(DownloadException.Code.FILE, "Cannot delete old file");
		}
		File part = partFile(target);
		File parent = part.getAbsoluteFile().getParentFile();
		try {
			new FileOutputStream(part).close();
			if (validator != null) {
				try (OutputStream out = new FileOutputStream(meta)) {
					out.write(validator.getBytes("UTF-8"));
				}
			}
		} catch (IOException e) {
			throw writeFailure(space, parent, e);
		}
	}

	private static void finish(File target) throws DownloadException {
		File part = partFile(target);
		if (!part.renameTo(target) && !(target.delete() && part.renameTo(target))) {
			throw new DownloadException(DownloadException.Code.FILE, "Cannot rename file");
		}
		metaFile(target).delete();
	}

	/** A weak ETag cannot be used for ranges. */
	private static String validatorOf(HttpURLConnection connection) {
		String etag = connection.getHeaderField("ETag");
		if (etag != null && !etag.startsWith("W/")) {
			return etag;
		}
		return connection.getHeaderField("Last-Modified");
	}

	private static String readValidator(File meta) {
		if (!meta.isFile() || meta.length() == 0 || meta.length() > 1024) {
			return null;
		}
		try (InputStream in = new FileInputStream(meta)) {
			byte[] bytes = new byte[(int) meta.length()];
			int length = 0;
			int count;
			while (length < bytes.length
					&& (count = in.read(bytes, length, bytes.length - length)) != -1) {
				length += count;
			}
			String value = new String(bytes, 0, length, "UTF-8").trim();
			return value.isEmpty() || value.indexOf('\n') >= 0 ? null : value;
		} catch (IOException e) {
			return null;
		}
	}

	private static Matcher match(Pattern pattern, String value) {
		if (value == null) {
			return null;
		}
		Matcher matcher = pattern.matcher(value.trim());
		return matcher.matches() ? matcher : null;
	}

	/** Returns -1 if unknown. */
	private static long parseLength(String value) {
		if (value == null) {
			return -1;
		}
		try {
			return Math.max(-1, Long.parseLong(value.trim()));
		} catch (NumberFormatException e) {
			return -1;
		}
	}

	private static File partFile(File target) {
		return new File(target.getPath() + ".part");
	}

	private static File metaFile(File target) {
		return new File(target.getPath() + ".part.meta");
	}

	static void checkCancelled(AtomicBoolean cancelled) throws DownloadException {
		if (cancelled.get()) {
			throw new DownloadException(DownloadException.Code.CANCELLED, "Cancelled");
		}
	}

	static DownloadException writeFailure(Space space, File dir, IOException e) {
		String message = String.valueOf(e.getMessage());
		boolean full = message.contains("ENOSPC")
				|| message.contains("No space left")
				|| space.usableBytes(dir) < BUFFER_SIZE;
		return new DownloadException(
				full ? DownloadException.Code.NO_SPACE : DownloadException.Code.FILE,
				"Cannot write file", e);
	}

	static void close(java.io.Closeable closeable) {
		try {
			closeable.close();
		} catch (IOException e) {
			// Nothing to do, the result is already known.
		}
	}

	/** Passes on the progress not more often than every 500 ms. */
	static class ProgressLimiter {
		private static final long INTERVAL_NS = 500_000_000L;
		private final Progress progress;
		private long last = System.nanoTime();

		ProgressLimiter(Progress progress) {
			this.progress = progress;
		}

		void update(long done, long total) {
			long now = System.nanoTime();
			if (now - last >= INTERVAL_NS) {
				last = now;
				progress.onProgress(done, total);
			}
		}
	}
}
