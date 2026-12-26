package com.scalemint.backend.service;

import com.scalemint.backend.entity.User;
import com.scalemint.backend.repository.UserRepository;
import com.scalemint.backend.security.WebhookRateLimiter;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;

@Service
@RequiredArgsConstructor
public class PasswordResetService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final String GENERIC_RESPONSE = "If an enabled ScaleMint account matches that email, a password reset link has been sent.";

    private final JdbcTemplate jdbc;
    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final ResendEmailService emailService;
    private final WebhookRateLimiter rateLimiter;

    @Transactional
    public String request(String email, String remoteAddress) {
        String normalized = email.strip().toLowerCase(java.util.Locale.ROOT);
        String ipKey = remoteAddress == null ? "unknown" : remoteAddress;
        if (!rateLimiter.allow("password-reset-ip:" + ipKey, 20)
                || !rateLimiter.allow("password-reset-email:" + normalized, 3)) return GENERIC_RESPONSE;

        jdbc.update("DELETE FROM password_reset_tokens WHERE expires_at < CURRENT_TIMESTAMP OR used_at < CURRENT_TIMESTAMP - INTERVAL '1 day'");
        User user = users.findByEmailIgnoreCase(normalized).filter(User::isEnabled).orElse(null);
        if (user == null) return GENERIC_RESPONSE;

        String rawToken = newToken();
        String tokenHash = sha256(rawToken);
        jdbc.update("UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP WHERE user_id = ? AND used_at IS NULL", user.getId());
        jdbc.update("INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)",
                user.getId(), tokenHash, Timestamp.from(Instant.now().plusSeconds(30 * 60)));
        emailService.sendNotice(user.getEmail(), "Reset your ScaleMint password", "Reset your password",
                "Use this one-time link within 30 minutes to choose a new password. If you did not request it, you can ignore this email.",
                "/reset-password#token=" + rawToken);
        return GENERIC_RESPONSE;
    }

    @Transactional
    public void complete(String rawToken, String newPassword) {
        if (rawToken == null || rawToken.length() < 32 || rawToken.length() > 128) {
            throw new IllegalArgumentException("This reset link is invalid or expired. Request a new one.");
        }
        var userIds = jdbc.query("""
                UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP
                WHERE token_hash = ? AND used_at IS NULL AND expires_at > CURRENT_TIMESTAMP
                RETURNING user_id
                """, (rs, row) -> rs.getObject("user_id", java.util.UUID.class), sha256(rawToken));
        if (userIds.size() != 1) throw new IllegalArgumentException("This reset link is invalid or expired. Request a new one.");
        User user = users.findById(userIds.get(0)).filter(User::isEnabled)
                .orElseThrow(() -> new IllegalArgumentException("This reset link is invalid or expired. Request a new one."));
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        user.setCredentialsChangedAt(Instant.now());
        users.save(user);
        jdbc.update("UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP WHERE user_id = ? AND used_at IS NULL", user.getId());
    }

    private String newToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private String sha256(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException("Secure token hashing is unavailable", ex);
        }
    }
}
