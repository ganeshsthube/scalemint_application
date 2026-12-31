package com.scalemint.backend.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardOpenOption;

@Service
@ConditionalOnProperty(name = "app.storage.mode", havingValue = "local", matchIfMissing = true)
public class LocalFileStorage implements FileStorage {
    private final Path root;

    public LocalFileStorage(@Value("${app.upload-dir:./uploads}") String uploadDir) {
        this.root = Paths.get(uploadDir).toAbsolutePath().normalize();
    }

    @Override
    public String store(String key, byte[] content, String contentType) {
        Path path = resolveNewKey(key);
        try {
            Files.createDirectories(path.getParent());
            Files.write(path, content, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE);
            return key;
        } catch (IOException exception) {
            throw new IllegalStateException("Could not store uploaded file", exception);
        }
    }

    @Override
    public InputStream open(String key) throws IOException {
        return Files.newInputStream(resolveExisting(key));
    }

    @Override
    public boolean exists(String key) {
        try {
            return Files.isRegularFile(resolveExisting(key));
        } catch (RuntimeException exception) {
            return false;
        }
    }

    @Override
    public String contentType(String key) {
        try {
            String detected = Files.probeContentType(resolveExisting(key));
            return detected == null ? "application/octet-stream" : detected;
        } catch (IOException | RuntimeException exception) {
            return "application/octet-stream";
        }
    }

    @Override
    public void delete(String key) throws IOException {
        Files.deleteIfExists(resolveExisting(key));
    }

    private Path resolveNewKey(String key) {
        Path relative = Paths.get(key);
        if (relative.isAbsolute()) throw new IllegalArgumentException("Storage key must be relative");
        Path path = root.resolve(relative).normalize();
        if (!path.startsWith(root)) throw new IllegalArgumentException("Invalid storage key");
        return path;
    }

    private Path resolveExisting(String key) {
        Path supplied = Paths.get(key);
        Path path;
        if (supplied.isAbsolute()) {
            path = supplied.normalize();
        } else {
            Path fromWorkingDirectory = Paths.get("").toAbsolutePath().resolve(supplied).normalize();
            path = fromWorkingDirectory.startsWith(root) ? fromWorkingDirectory : root.resolve(supplied).normalize();
        }
        if (!path.startsWith(root)) throw new IllegalArgumentException("Invalid storage key");
        return path;
    }
}
