package com.scalemint.backend.service;

import java.io.IOException;
import java.io.InputStream;

/** Stores private application attachments using opaque storage keys. */
public interface FileStorage {
    String store(String key, byte[] content, String contentType);

    InputStream open(String key) throws IOException;

    boolean exists(String key);

    String contentType(String key);

    void delete(String key) throws IOException;
}
