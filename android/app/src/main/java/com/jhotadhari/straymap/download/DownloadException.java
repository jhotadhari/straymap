package com.jhotadhari.straymap.download;

import java.io.IOException;

/** Failure of a download or of unpacking, with a code for the caller. */
public class DownloadException extends IOException {

	public enum Code {
		NETWORK,
		HTTP,
		NO_SPACE,
		CANCELLED,
		BROKEN_ZIP,
		UNSAFE_ENTRY,
		FILE
	}

	private static final long serialVersionUID = 1L;

	public final Code code;

	public DownloadException(Code code, String message) {
		super(message);
		this.code = code;
	}

	public DownloadException(Code code, String message, Throwable cause) {
		super(message, cause);
		this.code = code;
	}
}
