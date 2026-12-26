package com.scalemint.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.security.KeyFactory;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;

@Component
public class GoogleLeadSheetClient {
    private static final String TOKEN_URL = "https://oauth2.googleapis.com/token";
    private final ObjectMapper json;
    private final String credentialsFile;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private String accessToken;
    private Instant expiresAt = Instant.EPOCH;

    public GoogleLeadSheetClient(ObjectMapper json,
                                 @Value("${GOOGLE_SHEETS_CREDENTIALS_FILE:}") String credentialsFile) {
        this.json = json;
        this.credentialsFile = credentialsFile;
    }

    public boolean configured() {
        if (credentialsFile.isBlank()) return false;
        try {
            Path path = Path.of(credentialsFile);
            return java.nio.file.Files.isRegularFile(path) && java.nio.file.Files.isReadable(path);
        } catch (RuntimeException ex) {
            return false;
        }
    }

    public JsonNode rows(String spreadsheetId, String tab, int from, int to) throws Exception {
        String range = "'" + tab.replace("'", "''") + "'!" + from + ":" + to;
        URI uri = URI.create("https://sheets.googleapis.com/v4/spreadsheets/" + spreadsheetId
                + "/values/" + URLEncoder.encode(range, StandardCharsets.UTF_8).replace("+", "%20"));
        return send(HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(10))
                .header("Authorization", "Bearer " + token()).GET().build()).path("values");
    }

    private synchronized String token() throws Exception {
        Instant now = Instant.now();
        if (now.isBefore(expiresAt)) return accessToken;
        JsonNode account = json.readTree(Path.of(credentialsFile).toFile());
        String key = account.path("private_key").asText().replace("-----BEGIN PRIVATE KEY-----", "")
                .replace("-----END PRIVATE KEY-----", "").replaceAll("\\s", "");
        var privateKey = KeyFactory.getInstance("RSA").generatePrivate(
                new PKCS8EncodedKeySpec(Base64.getDecoder().decode(key)));
        var encoder = Base64.getUrlEncoder().withoutPadding();
        String payload = encoder.encodeToString(json.writeValueAsBytes(Map.of("alg", "RS256", "typ", "JWT")))
                + "." + encoder.encodeToString(json.writeValueAsBytes(Map.of(
                "iss", account.path("client_email").asText(), "aud", TOKEN_URL,
                "scope", "https://www.googleapis.com/auth/spreadsheets.readonly",
                "iat", now.getEpochSecond(), "exp", now.plusSeconds(3600).getEpochSecond())));
        Signature signature = Signature.getInstance("SHA256withRSA");
        signature.initSign(privateKey);
        signature.update(payload.getBytes(StandardCharsets.UTF_8));
        String jwt = payload + "." + encoder.encodeToString(signature.sign());
        JsonNode response = send(HttpRequest.newBuilder(URI.create(TOKEN_URL)).timeout(Duration.ofSeconds(10))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(
                        "grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=" + jwt))
                .build());
        accessToken = response.path("access_token").asText();
        if (accessToken.isBlank()) throw new IOException("Google returned no access token");
        expiresAt = now.plusSeconds(Math.max(0, response.path("expires_in").asInt(3600) - 60));
        return accessToken;
    }

    private JsonNode send(HttpRequest request) throws IOException, InterruptedException {
        var response = http.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() != 200) throw new IOException("Google API HTTP " + response.statusCode());
        return json.readTree(response.body());
    }
}
