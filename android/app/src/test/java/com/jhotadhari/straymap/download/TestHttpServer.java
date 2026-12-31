package com.jhotadhari.straymap.download;

import java.io.BufferedReader;
import java.io.Closeable;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** A very small HTTP server for tests, one request per connection, local only. */
class TestHttpServer implements Closeable {

	static class Request {
		String path;
		/** Header names are lower case. */
		final Map<String, String> headers = new LinkedHashMap<>();
	}

	static class Response {
		int status = 200;
		final Map<String, String> headers = new LinkedHashMap<>();
		byte[] body = new byte[0];
		/** Number of body bytes which are really sent, -1 for all. */
		int sendOnly = -1;

		Response(int status) {
			this.status = status;
		}

		Response header(String name, String value) {
			headers.put(name, value);
			return this;
		}

		Response body(byte[] bytes) {
			body = bytes;
			return this;
		}

		Response breakAfter(int bytes) {
			sendOnly = bytes;
			return this;
		}
	}

	interface Handler {
		Response handle(Request request);
	}

	final List<Request> requests = new ArrayList<>();
	private final ServerSocket socket;
	private volatile Handler handler;

	TestHttpServer() throws IOException {
		socket = new ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"));
		Thread thread = new Thread(this::serve);
		thread.setDaemon(true);
		thread.start();
	}

	void setHandler(Handler handler) {
		this.handler = handler;
	}

	int port() {
		return socket.getLocalPort();
	}

	String url(String path) {
		return "http://127.0.0.1:" + port() + path;
	}

	private void serve() {
		while (!socket.isClosed()) {
			try (Socket client = socket.accept()) {
				BufferedReader reader = new BufferedReader(
						new InputStreamReader(client.getInputStream(), "ISO-8859-1"));
				String line = reader.readLine();
				if (line == null) {
					continue;
				}
				Request request = new Request();
				request.path = line.split(" ")[1];
				while ((line = reader.readLine()) != null && !line.isEmpty()) {
					int colon = line.indexOf(':');
					request.headers.put(
							line.substring(0, colon).toLowerCase(Locale.ROOT),
							line.substring(colon + 1).trim());
				}
				synchronized (requests) {
					requests.add(request);
				}
				respond(client.getOutputStream(), handler.handle(request));
			} catch (IOException e) {
				// The client went away or the server was closed.
			}
		}
	}

	private void respond(OutputStream out, Response response) throws IOException {
		StringBuilder head = new StringBuilder("HTTP/1.1 " + response.status + " X\r\n");
		for (Map.Entry<String, String> header : response.headers.entrySet()) {
			head.append(header.getKey()).append(": ").append(header.getValue()).append("\r\n");
		}
		head.append("Content-Length: ").append(response.body.length).append("\r\n");
		head.append("Connection: close\r\n\r\n");
		out.write(head.toString().getBytes("ISO-8859-1"));
		out.write(response.body, 0, response.sendOnly < 0 ? response.body.length : response.sendOnly);
		out.flush();
	}

	@Override
	public void close() throws IOException {
		socket.close();
	}
}
