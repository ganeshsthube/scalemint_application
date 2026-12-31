package com.scalemint.backend.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.core.ResponseInputStream;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;
import software.amazon.awssdk.services.s3.model.HeadObjectRequest;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;
import software.amazon.awssdk.services.s3.model.ServerSideEncryption;

import java.io.IOException;
import java.io.InputStream;

@Service
@ConditionalOnProperty(name = "app.storage.mode", havingValue = "s3")
public class S3FileStorage implements FileStorage {
    private final S3Client s3;
    private final String bucket;

    public S3FileStorage(S3Client s3, @Value("${app.storage.s3.bucket}") String bucket) {
        this.s3 = s3;
        this.bucket = bucket;
    }

    @Override
    public String store(String key, byte[] content, String contentType) {
        String safeKey = validateKey(key);
        PutObjectRequest.Builder request = PutObjectRequest.builder()
                .bucket(bucket)
                .key(safeKey)
                .serverSideEncryption(ServerSideEncryption.AES256);
        if (contentType != null && !contentType.isBlank()) request.contentType(contentType);
        s3.putObject(request.build(), RequestBody.fromBytes(content));
        return safeKey;
    }

    @Override
    public InputStream open(String key) {
        ResponseInputStream<GetObjectResponse> response = s3.getObject(
                GetObjectRequest.builder().bucket(bucket).key(validateKey(key)).build());
        return response;
    }

    @Override
    public boolean exists(String key) {
        try {
            s3.headObject(HeadObjectRequest.builder().bucket(bucket).key(validateKey(key)).build());
            return true;
        } catch (NoSuchKeyException exception) {
            return false;
        } catch (S3Exception exception) {
            if (exception.statusCode() == 404) return false;
            throw exception;
        }
    }

    @Override
    public String contentType(String key) {
        try {
            String contentType = s3.headObject(HeadObjectRequest.builder().bucket(bucket).key(validateKey(key)).build())
                    .contentType();
            return contentType == null ? "application/octet-stream" : contentType;
        } catch (S3Exception exception) {
            if (exception.statusCode() == 404) return "application/octet-stream";
            throw exception;
        }
    }

    @Override
    public void delete(String key) throws IOException {
        s3.deleteObject(DeleteObjectRequest.builder().bucket(bucket).key(validateKey(key)).build());
    }

    private String validateKey(String key) {
        if (key == null || key.isBlank() || key.startsWith("/") || key.contains("..") || key.contains("\\")) {
            throw new IllegalArgumentException("Invalid storage key");
        }
        return key;
    }
}
