package com.jhotadhari.straymap.download;

import static com.jhotadhari.straymap.download.FileDownloaderTest.randomBytes;
import static com.jhotadhari.straymap.download.FileDownloaderTest.read;
import static com.jhotadhari.straymap.download.FileDownloaderTest.write;
import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.zip.CRC32;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class UnpackerTest {

	@Rule
	public TemporaryFolder folder = new TemporaryFolder();

	private File zip;
	private File dest;
	private long usable = Long.MAX_VALUE;
	private final AtomicBoolean cancelled = new AtomicBoolean();
	private long lastDone;
	private long lastTotal;

	@Before
	public void setUp() throws IOException {
		zip = new File(folder.getRoot(), "a.zip");
		dest = new File(folder.getRoot(), "dest");
	}

	private List<File> unpack() throws DownloadException {
		return new Unpacker(dir -> usable).unpack(zip, dest, (done, total) -> {
			lastDone = done;
			lastTotal = total;
		}, cancelled);
	}

	private DownloadException.Code failure() {
		try {
			unpack();
		} catch (DownloadException e) {
			return e.code;
		}
		fail("Expected a failure");
		return null;
	}

	/** Pairs of entry name and content. A name ending with a slash is a folder. */
	private void zip(Object... entries) throws IOException {
		try (ZipOutputStream out = new ZipOutputStream(new FileOutputStream(zip))) {
			for (int i = 0; i < entries.length; i += 2) {
				out.putNextEntry(new ZipEntry((String) entries[i]));
				out.write((byte[]) entries[i + 1]);
				out.closeEntry();
			}
		}
	}

	/** All files below the folder, with relative paths. */
	private static List<String> files(File dir) {
		List<String> result = new ArrayList<>();
		File[] children = dir.listFiles();
		if (children != null) {
			for (File child : children) {
				if (child.isDirectory()) {
					for (String path : files(child)) {
						result.add(child.getName() + "/" + path);
					}
				} else {
					result.add(child.getName());
				}
			}
		}
		java.util.Collections.sort(result);
		return result;
	}

	@Test
	public void unpacksSubfolders() throws Exception {
		byte[] big = randomBytes(200_000, 1);
		zip("a.txt", new byte[] {1}, "sub/", new byte[0], "sub/deep/b.bin", big, "empty/", new byte[0]);
		List<File> result = unpack();
		assertEquals(Arrays.asList(new File(dest, "a.txt"), new File(dest, "sub/deep/b.bin")), result);
		assertArrayEquals(big, read(new File(dest, "sub/deep/b.bin")));
		assertEquals(Arrays.asList("a.txt", "sub/deep/b.bin"), files(dest));
		assertTrue(new File(dest, "empty").isDirectory());
		assertTrue(zip.exists());
		assertEquals(200_001, lastDone);
		assertEquals(200_001, lastTotal);
	}

	@Test
	public void replacesExistingFiles() throws Exception {
		dest.mkdirs();
		write(new File(dest, "a.txt"), new byte[] {9, 9});
		zip("a.txt", new byte[] {1});
		unpack();
		assertArrayEquals(new byte[] {1}, read(new File(dest, "a.txt")));
	}

	@Test
	public void notAZip() throws Exception {
		write(zip, randomBytes(1000, 2));
		assertEquals(DownloadException.Code.BROKEN_ZIP, failure());
	}

	@Test
	public void truncatedZip() throws Exception {
		zip("a.bin", randomBytes(100_000, 3));
		write(zip, Arrays.copyOf(read(zip), 50_000));
		assertEquals(DownloadException.Code.BROKEN_ZIP, failure());
		assertTrue(files(dest).isEmpty());
	}

	@Test
	public void wrongCrcKeepsExistingFiles() throws Exception {
		byte[] content = {10, 20, 30, 40, 50, 60, 70, 80};
		try (ZipOutputStream out = new ZipOutputStream(new FileOutputStream(zip))) {
			out.putNextEntry(new ZipEntry("good.txt"));
			out.write(1);
			ZipEntry stored = new ZipEntry("sub/bad.bin");
			stored.setMethod(ZipEntry.STORED);
			stored.setSize(content.length);
			CRC32 crc = new CRC32();
			crc.update(content);
			stored.setCrc(crc.getValue());
			out.putNextEntry(stored);
			out.write(content);
		}
		byte[] bytes = read(zip);
		bytes[indexOf(bytes, content)]++;
		write(zip, bytes);
		dest.mkdirs();
		write(new File(dest, "good.txt"), new byte[] {9});

		assertEquals(DownloadException.Code.BROKEN_ZIP, failure());
		assertArrayEquals(new byte[] {9}, read(new File(dest, "good.txt")));
		assertEquals(Arrays.asList("good.txt"), files(dest));
		assertFalse(new File(dest, "sub").exists());
	}

	@Test
	public void corruptCompressedData() throws Exception {
		zip("a.bin", new byte[10_000]);
		byte[] bytes = read(zip);
		// The data starts after the local header of 30 bytes and the name.
		bytes[35] = (byte) 0xff;
		bytes[36] = (byte) 0xff;
		write(zip, bytes);
		assertEquals(DownloadException.Code.BROKEN_ZIP, failure());
		assertTrue(files(dest).isEmpty());
	}

	@Test
	public void refusesUnsafeNames() throws Exception {
		String[] names = {
			"../x", "sub/../../x", "/abs", "..\\x", "sub\\x", "a/..", ".", new File(folder.getRoot(), "x").getPath()
		};
		for (String name : names) {
			zip("first.txt", new byte[] {1}, name, new byte[] {2});
			assertEquals(name, DownloadException.Code.UNSAFE_ENTRY, failure());
			assertTrue(name, files(dest).isEmpty());
			assertFalse(name, new File(folder.getRoot(), "x").exists());
		}
	}

	@Test
	public void refusesTwoEntriesForOneFile() throws Exception {
		zip("a", new byte[] {1}, "./a", new byte[] {2});
		assertEquals(DownloadException.Code.BROKEN_ZIP, failure());
		assertTrue(files(dest).isEmpty());
	}

	@Test
	public void refusesEntryNamedLikeTemporaryFile() throws Exception {
		zip("a", new byte[] {1}, ".a.tmp", new byte[] {2});
		assertEquals(DownloadException.Code.BROKEN_ZIP, failure());
		assertTrue(files(dest).isEmpty());
	}

	@Test
	public void folderInTheWay() throws Exception {
		new File(dest, "b").mkdirs();
		write(new File(dest, "a"), new byte[] {9});
		zip("a", new byte[] {1}, "b", new byte[] {2});
		assertEquals(DownloadException.Code.FILE, failure());
		assertArrayEquals(new byte[] {9}, read(new File(dest, "a")));
		assertEquals(Arrays.asList("a"), files(dest));
	}

	@Test
	public void notEnoughSpace() throws Exception {
		zip("a", new byte[600], "b", new byte[600]);
		usable = 1000;
		assertEquals(DownloadException.Code.NO_SPACE, failure());
		assertTrue(files(dest).isEmpty());
	}

	@Test
	public void cancel() throws Exception {
		dest.mkdirs();
		write(new File(dest, "a"), new byte[] {9});
		zip("a", new byte[] {1});
		cancelled.set(true);
		assertEquals(DownloadException.Code.CANCELLED, failure());
		assertArrayEquals(new byte[] {9}, read(new File(dest, "a")));
		assertEquals(Arrays.asList("a"), files(dest));
	}

	private static int indexOf(byte[] haystack, byte[] needle) {
		for (int i = 0; i <= haystack.length - needle.length; i++) {
			if (Arrays.equals(Arrays.copyOfRange(haystack, i, i + needle.length), needle)) {
				return i;
			}
		}
		throw new AssertionError("Not found");
	}

	@Test
	public void deletesWhatAnEndedUnpackingLeftBehind() throws IOException {
		zip("a.map", randomBytes(10, 1), "sub/b.xml", randomBytes(10, 1));
		new File(dest, "sub").mkdirs();
		write(new File(dest, ".a.map.tmp"), randomBytes(5, 2));
		write(new File(dest, "sub/.b.xml.tmp"), randomBytes(5, 2));
		write(new File(dest, "a.map"), randomBytes(5, 2));

		Unpacker.deleteTempFiles(zip, dest);

		assertEquals(Arrays.asList("a.map"), files(dest));
	}

	@Test
	public void twoThemesWithTheSameFolderNameStayApart() throws Exception {
		byte[] elevate = randomBytes(10, 3);
		File elevateDir = new File(dest, "Elevate");
		File altiDir = new File(dest, "Alti");
		zip("Elevate.xml", elevate, "ele-res/a.svg", elevate);
		new Unpacker(dir -> usable).unpack(zip, elevateDir, (done, total) -> {}, cancelled);

		// Installing and then updating the other one.
		for (int version = 4; version < 6; version++) {
			byte[] alti = randomBytes(10, version);
			zip("Alti.xml", alti, "ele-res/a.svg", alti);
			new Unpacker(dir -> usable).unpack(zip, altiDir, (done, total) -> {}, cancelled);
			assertArrayEquals(alti, read(new File(altiDir, "ele-res/a.svg")));
		}
		Unpacker.deleteTempFiles(zip, altiDir);

		assertArrayEquals(elevate, read(new File(elevateDir, "ele-res/a.svg")));
		assertEquals(Arrays.asList("Elevate.xml", "ele-res/a.svg"), files(elevateDir));
	}
}
