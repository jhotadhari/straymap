package com.jhotadhari.straymap.download;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.Arrays;
import java.util.Random;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.After;
import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class FileDownloaderTest {

	@Rule
	public TemporaryFolder folder = new TemporaryFolder();

	private TestHttpServer server;
	private File target;
	private File part;
	private File meta;
	private long usable = Long.MAX_VALUE;
	private final AtomicBoolean cancelled = new AtomicBoolean();
	private final byte[] data = randomBytes(300_000, 1);
	private long lastDone;
	private long lastTotal;

	@Before
	public void setUp() throws IOException {
		server = new TestHttpServer();
		target = new File(folder.getRoot(), "map.bin");
		part = new File(folder.getRoot(), "map.bin.part");
		meta = new File(folder.getRoot(), "map.bin.part.meta");
	}

	@After
	public void tearDown() throws IOException {
		server.close();
	}

	private void download() throws DownloadException {
		download("/file");
	}

	private void download(String path) throws DownloadException {
		new FileDownloader(dir -> usable).download(server.url(path), target, (done, total) -> {
			lastDone = done;
			lastTotal = total;
		}, cancelled);
	}

	private DownloadException.Code failure() {
		try {
			download();
		} catch (DownloadException e) {
			return e.code;
		}
		fail("Expected a failure");
		return null;
	}

	/** Serves the bytes with an ETag and supports Range and If-Range. */
	private static TestHttpServer.Response serve(TestHttpServer.Request request, byte[] bytes, String etag) {
		String range = request.headers.get("range");
		if (range != null && etag.equals(request.headers.get("if-range"))) {
			int from = Integer.parseInt(range.substring("bytes=".length(), range.length() - 1));
			if (from >= bytes.length) {
				return new TestHttpServer.Response(416)
						.header("Content-Range", "bytes */" + bytes.length);
			}
			return new TestHttpServer.Response(206)
					.header("ETag", etag)
					.header("Content-Range", "bytes " + from + "-" + (bytes.length - 1) + "/" + bytes.length)
					.body(Arrays.copyOfRange(bytes, from, bytes.length));
		}
		return new TestHttpServer.Response(200).header("ETag", etag).body(bytes);
	}

	@Test
	public void fullDownload() throws Exception {
		write(target, new byte[] {1, 2, 3});
		server.setHandler(request -> serve(request, data, "\"a\""));
		download();
		assertArrayEquals(data, read(target));
		assertFalse(part.exists());
		assertFalse(meta.exists());
		assertEquals(data.length, lastDone);
		assertEquals(data.length, lastTotal);
		TestHttpServer.Request request = server.requests.get(0);
		assertEquals("Straymap", request.headers.get("user-agent"));
		assertEquals("identity", request.headers.get("accept-encoding"));
		assertNull(request.headers.get("range"));
	}

	@Test
	public void continuesAfterBrokenConnection() throws Exception {
		server.setHandler(request -> serve(request, data, "\"a\"").breakAfter(100_000));
		assertEquals(DownloadException.Code.NETWORK, failure());
		assertFalse(target.exists());
		assertEquals(100_000, part.length());

		server.setHandler(request -> serve(request, data, "\"a\""));
		download();
		assertArrayEquals(data, read(target));
		assertEquals("bytes=100000-", server.requests.get(1).headers.get("range"));
		assertEquals("\"a\"", server.requests.get(1).headers.get("if-range"));
		assertFalse(part.exists());
		assertFalse(meta.exists());
	}

	@Test
	public void startsOverWhenServerFileChanged() throws Exception {
		server.setHandler(request -> serve(request, data, "\"a\"").breakAfter(100_000));
		failure();
		byte[] changed = randomBytes(200_000, 2);
		server.setHandler(request -> serve(request, changed, "\"b\""));
		download();
		assertArrayEquals(changed, read(target));
	}

	@Test
	public void usesLastModifiedInsteadOfWeakEtag() throws Exception {
		String date = "Wed, 21 Oct 2015 07:28:00 GMT";
		server.setHandler(request -> new TestHttpServer.Response(200)
				.header("ETag", "W/\"a\"")
				.header("Last-Modified", date)
				.body(data)
				.breakAfter(1000));
		failure();
		server.setHandler(request -> serve(request, data, date));
		download();
		assertEquals(date, server.requests.get(1).headers.get("if-range"));
		assertArrayEquals(data, read(target));
	}

	@Test
	public void startsOverWithoutValidator() throws Exception {
		server.setHandler(request -> new TestHttpServer.Response(200).body(data).breakAfter(1000));
		failure();
		assertEquals(1000, part.length());
		server.setHandler(request -> new TestHttpServer.Response(200).body(data));
		download();
		assertNull(server.requests.get(1).headers.get("range"));
		assertArrayEquals(data, read(target));
	}

	@Test
	public void finishesCompletePartOn416() throws Exception {
		write(part, data);
		write(meta, "\"a\"".getBytes("UTF-8"));
		server.setHandler(request -> serve(request, data, "\"a\""));
		download();
		assertArrayEquals(data, read(target));
		assertEquals(1, server.requests.size());
		assertFalse(part.exists());
		assertFalse(meta.exists());
	}

	@Test
	public void startsOverOn416WithOtherSize() throws Exception {
		write(part, randomBytes(data.length + 10, 3));
		write(meta, "\"a\"".getBytes("UTF-8"));
		server.setHandler(request -> serve(request, data, "\"a\""));
		download();
		assertArrayEquals(data, read(target));
		assertEquals(2, server.requests.size());
	}

	@Test
	public void startsOverOnWrongContentRange() throws Exception {
		write(part, new byte[500]);
		write(meta, "\"a\"".getBytes("UTF-8"));
		server.setHandler(request -> request.headers.containsKey("range")
				? new TestHttpServer.Response(206)
						.header("Content-Range", "bytes 0-9/10")
						.body(new byte[10])
				: serve(request, data, "\"a\""));
		download();
		assertArrayEquals(data, read(target));
	}

	@Test
	public void notEnoughSpace() throws Exception {
		usable = 1000;
		server.setHandler(request -> serve(request, data, "\"a\""));
		assertEquals(DownloadException.Code.NO_SPACE, failure());
		assertFalse(target.exists());
	}

	@Test
	public void notEnoughSpaceKeepsPart() throws Exception {
		server.setHandler(request -> serve(request, data, "\"a\"").breakAfter(1000));
		failure();
		usable = 10;
		server.setHandler(request -> serve(request, data, "\"a\""));
		assertEquals(DownloadException.Code.NO_SPACE, failure());
		assertEquals(1000, part.length());
	}

	@Test
	public void cancelKeepsPart() throws Exception {
		write(part, Arrays.copyOf(data, 1000));
		write(meta, "\"a\"".getBytes("UTF-8"));
		server.setHandler(request -> {
			cancelled.set(true);
			return serve(request, data, "\"a\"");
		});
		assertEquals(DownloadException.Code.CANCELLED, failure());
		assertEquals(1000, part.length());
		assertTrue(meta.exists());
		assertFalse(target.exists());

		FileDownloader.deletePartFiles(target);
		assertFalse(part.exists());
		assertFalse(meta.exists());
	}

	@Test
	public void httpError() {
		server.setHandler(request -> new TestHttpServer.Response(404));
		assertEquals(DownloadException.Code.HTTP, failure());
		assertFalse(target.exists());
	}

	@Test
	public void noServer() throws Exception {
		server.close();
		assertEquals(DownloadException.Code.NETWORK, failure());
	}

	@Test
	public void refusesRedirectToOtherHost() {
		server.setHandler(request -> new TestHttpServer.Response(302)
				.header("Location", "http://localhost:" + server.port() + "/other"));
		assertEquals(DownloadException.Code.HTTP, failure());
		assertEquals(1, server.requests.size());
	}

	@Test
	public void followsRedirectToDeclaredHost() throws Exception {
		server.setHandler(request -> request.path.equals("/file")
				? new TestHttpServer.Response(302)
						.header("Location", "http://localhost:" + server.port() + "/other")
				: serve(request, data, "\"a\""));
		new FileDownloader(dir -> usable, Collections.singleton("localhost"))
				.download(server.url("/file"), target, (done, total) -> {}, new AtomicBoolean());
		assertArrayEquals(data, read(target));
	}

	@Test
	public void refusesRedirectToOtherProtocol() {
		server.setHandler(request -> new TestHttpServer.Response(301)
				.header("Location", "https://127.0.0.1:" + server.port() + "/other"));
		assertEquals(DownloadException.Code.HTTP, failure());
		assertEquals(1, server.requests.size());
	}

	@Test
	public void followsThreeRedirects() throws Exception {
		server.setHandler(request -> {
			int step = request.path.equals("/file") ? 0 : Integer.parseInt(request.path.substring(1));
			return step < 3
					? new TestHttpServer.Response(302).header("Location", "/" + (step + 1))
					: serve(request, data, "\"a\"");
		});
		download();
		assertArrayEquals(data, read(target));
	}

	@Test
	public void refusesFourRedirects() {
		server.setHandler(request -> new TestHttpServer.Response(302).header("Location", "/again"));
		assertEquals(DownloadException.Code.HTTP, failure());
		assertEquals(4, server.requests.size());
	}

	static byte[] randomBytes(int length, long seed) {
		byte[] bytes = new byte[length];
		new Random(seed).nextBytes(bytes);
		return bytes;
	}

	static void write(File file, byte[] bytes) throws IOException {
		try (FileOutputStream out = new FileOutputStream(file)) {
			out.write(bytes);
		}
	}

	static byte[] read(File file) throws IOException {
		try (InputStream in = new FileInputStream(file)) {
			ByteArrayOutputStream out = new ByteArrayOutputStream();
			byte[] buffer = new byte[8192];
			int count;
			while ((count = in.read(buffer)) != -1) {
				out.write(buffer, 0, count);
			}
			return out.toByteArray();
		}
	}
}
