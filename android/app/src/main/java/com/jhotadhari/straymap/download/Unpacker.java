package com.jhotadhari.straymap.download;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.zip.CRC32;
import java.util.zip.ZipEntry;
import java.util.zip.ZipException;
import java.util.zip.ZipFile;

/**
 * Unpacks a zip file. The files get their final names only when all of them are complete, so a
 * failure leaves existing files as they were.
 */
public class Unpacker {

	private static final int BUFFER_SIZE = 64 * 1024;

	private final FileDownloader.Space space;

	public Unpacker(FileDownloader.Space space) {
		this.space = space;
	}

	private static class Item {
		ZipEntry entry;
		File file;
		File temp;
	}

	/** Returns the unpacked files. The zip file is kept. */
	public List<File> unpack(File zip, File destDir, FileDownloader.Progress progress,
			AtomicBoolean cancelled) throws DownloadException {
		FileDownloader.checkCancelled(cancelled);
		if (!zip.isFile()) {
			throw new DownloadException(DownloadException.Code.BROKEN_ZIP, "Zip file not found");
		}
		ZipFile zipFile;
		try {
			zipFile = new ZipFile(zip);
		} catch (ZipException e) {
			// Newer Android versions refuse unsafe names already when opening the file.
			boolean unsafe = String.valueOf(e.getMessage()).contains("Invalid zip entry path");
			throw new DownloadException(
					unsafe ? DownloadException.Code.UNSAFE_ENTRY : DownloadException.Code.BROKEN_ZIP,
					"Cannot open zip file", e);
		} catch (IOException e) {
			throw new DownloadException(DownloadException.Code.FILE, "Cannot read zip file", e);
		} catch (RuntimeException e) {
			// Thrown for some damaged names.
			throw new DownloadException(DownloadException.Code.BROKEN_ZIP, "Cannot open zip file", e);
		}

		List<File> createdDirs = new ArrayList<>();
		List<Item> items = new ArrayList<>();
		boolean success = false;
		try {
			List<File> folders = new ArrayList<>();
			long total = plan(zipFile, destDir, items, folders);

			createDirs(destDir, createdDirs);
			if (space.usableBytes(destDir) < total) {
				throw new DownloadException(DownloadException.Code.NO_SPACE, "Not enough space");
			}
			for (File folder : folders) {
				createDirs(folder, createdDirs);
			}

			FileDownloader.ProgressLimiter limiter = new FileDownloader.ProgressLimiter(progress);
			long done = 0;
			for (Item item : items) {
				FileDownloader.checkCancelled(cancelled);
				createDirs(item.file.getParentFile(), createdDirs);
				done = extract(zipFile, item, done, total, limiter, cancelled);
			}
			FileDownloader.checkCancelled(cancelled);

			List<File> result = new ArrayList<>();
			for (Item item : items) {
				if (!item.temp.renameTo(item.file)) {
					throw new DownloadException(DownloadException.Code.FILE, "Cannot rename file");
				}
				result.add(item.file);
			}
			success = true;
			progress.onProgress(done, total);
			return result;
		} finally {
			if (!success) {
				for (Item item : items) {
					item.temp.delete();
				}
				// Only empty folders can be deleted.
				Collections.reverse(createdDirs);
				for (File dir : createdDirs) {
					dir.delete();
				}
			}
			FileDownloader.close(zipFile);
		}
	}

	/** Deletes what unpacking left behind when the app was ended in the middle of it. */
	public static void deleteTempFiles(File zip, File destDir) {
		ZipFile zipFile = null;
		try {
			zipFile = new ZipFile(zip);
			String root = destDir.getCanonicalPath();
			Enumeration<? extends ZipEntry> entries = zipFile.entries();
			while (entries.hasMoreElements()) {
				ZipEntry entry = entries.nextElement();
				if (!entry.isDirectory()) {
					tempFile(resolve(destDir, root, entry)).delete();
				}
			}
		} catch (IOException | RuntimeException e) {
			// Without a readable zip the names are not known.
		} finally {
			if (zipFile != null) {
				FileDownloader.close(zipFile);
			}
		}
	}

	private static File tempFile(File file) {
		return new File(file.getParentFile(), "." + file.getName() + ".tmp");
	}

	/** Checks all entries before anything is written. Returns the unpacked size. */
	private long plan(ZipFile zipFile, File destDir, List<Item> items, List<File> folders)
			throws DownloadException {
		long total = 0;
		Set<String> files = new HashSet<>();
		try {
			String root = destDir.getCanonicalPath();
			Enumeration<? extends ZipEntry> entries = zipFile.entries();
			while (entries.hasMoreElements()) {
				ZipEntry entry = entries.nextElement();
				File file = resolve(destDir, root, entry);
				if (entry.isDirectory()) {
					folders.add(file);
					continue;
				}
				if (!files.add(file.getPath())) {
					throw new DownloadException(DownloadException.Code.BROKEN_ZIP, "Duplicate entry");
				}
				if (file.isDirectory()) {
					throw new DownloadException(DownloadException.Code.FILE, "A folder is in the way");
				}
				long size = entry.getSize();
				if (size < 0 || total + size < 0) {
					throw new DownloadException(DownloadException.Code.BROKEN_ZIP, "Bad entry size");
				}
				total += size;
				Item item = new Item();
				item.entry = entry;
				item.file = file;
				item.temp = tempFile(file);
				items.add(item);
			}
		} catch (DownloadException e) {
			items.clear();
			throw e;
		} catch (IOException e) {
			items.clear();
			throw new DownloadException(DownloadException.Code.FILE, "Cannot resolve path", e);
		} catch (RuntimeException e) {
			items.clear();
			throw new DownloadException(DownloadException.Code.BROKEN_ZIP, "Bad entry", e);
		}
		for (Item item : items) {
			if (files.contains(item.temp.getPath())) {
				items.clear();
				throw new DownloadException(DownloadException.Code.BROKEN_ZIP, "Conflicting entry");
			}
		}
		return total;
	}

	private static File resolve(File destDir, String root, ZipEntry entry) throws IOException {
		String name = entry.getName();
		boolean unsafe = name.startsWith("/") || name.indexOf('\\') >= 0 || name.indexOf('\0') >= 0;
		for (String segment : name.split("/")) {
			unsafe |= segment.equals("..");
		}
		if (!unsafe) {
			String path = new File(destDir, name).getCanonicalPath();
			String prefix = root.endsWith(File.separator) ? root : root + File.separator;
			if (path.startsWith(prefix)) {
				return new File(destDir, path.substring(prefix.length()));
			}
			if (path.equals(root) && entry.isDirectory()) {
				return destDir;
			}
		}
		throw new DownloadException(DownloadException.Code.UNSAFE_ENTRY, "Unsafe entry in zip file");
	}

	private static void createDirs(File dir, List<File> created) throws DownloadException {
		List<File> missing = new ArrayList<>();
		for (File f = dir.getAbsoluteFile(); f != null && !f.exists(); f = f.getParentFile()) {
			missing.add(f);
		}
		Collections.reverse(missing);
		for (File f : missing) {
			if (f.mkdir()) {
				created.add(f);
			}
		}
		if (!dir.isDirectory()) {
			throw new DownloadException(DownloadException.Code.FILE, "Cannot create folder");
		}
	}

	/** Writes one entry to its temporary file and returns the new number of bytes done. */
	private long extract(ZipFile zipFile, Item item, long done, long total,
			FileDownloader.ProgressLimiter limiter, AtomicBoolean cancelled)
			throws DownloadException {
		File parent = item.temp.getAbsoluteFile().getParentFile();
		long expected = item.entry.getSize();
		long size = 0;
		CRC32 crc = new CRC32();
		byte[] buffer = new byte[BUFFER_SIZE];
		InputStream in = null;
		OutputStream out = null;
		try {
			try {
				in = zipFile.getInputStream(item.entry);
			} catch (IOException e) {
				throw broken(e);
			}
			try {
				out = new FileOutputStream(item.temp);
			} catch (IOException e) {
				throw FileDownloader.writeFailure(space, parent, e);
			}
			while (true) {
				FileDownloader.checkCancelled(cancelled);
				int count;
				try {
					count = in.read(buffer);
				} catch (IOException | RuntimeException e) {
					throw broken(e);
				}
				if (count == -1) {
					break;
				}
				size += count;
				// Stop early if the entry is bigger than announced.
				if (size > expected) {
					throw broken(null);
				}
				crc.update(buffer, 0, count);
				try {
					out.write(buffer, 0, count);
				} catch (IOException e) {
					throw FileDownloader.writeFailure(space, parent, e);
				}
				done += count;
				limiter.update(done, total);
			}
			try {
				out.close();
			} catch (IOException e) {
				throw FileDownloader.writeFailure(space, parent, e);
			}
		} finally {
			if (in != null) {
				FileDownloader.close(in);
			}
			if (out != null) {
				FileDownloader.close(out);
			}
		}
		if (size != expected || (item.entry.getCrc() != -1 && crc.getValue() != item.entry.getCrc())) {
			throw broken(null);
		}
		return done;
	}

	private static DownloadException broken(Throwable cause) {
		return new DownloadException(DownloadException.Code.BROKEN_ZIP, "Zip file is damaged", cause);
	}
}
