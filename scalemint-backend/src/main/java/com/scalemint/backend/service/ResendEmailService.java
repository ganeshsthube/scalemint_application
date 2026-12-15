package com.scalemint.backend.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.Map;

/** Shared, best-effort transactional email delivery through the configured Resend account. */
@Service
@Slf4j
public class ResendEmailService {
    @Value("${resend.api-key:}")
    private String apiKey;

    @Value("${resend.from-email:onboarding@resend.dev}")
    private String fromEmail;

    @Value("${app.frontend-url:http://localhost:5173}")
    private String frontendUrl;

    private final RestClient client = RestClient.create("https://api.resend.com");

    public String frontendLink(String path) {
        return frontendUrl.replaceAll("/$", "") + (path.startsWith("/") ? path : "/" + path);
    }

    public void sendNotice(String to, String subject, String heading, String message, String path) {
        if (to == null || to.isBlank()) return;
        if (apiKey == null || apiKey.isBlank()) {
            log.info("RESEND_API_KEY not configured - skipping email to {} ({})", to, subject);
            return;
        }
        if (TransactionSynchronizationManager.isSynchronizationActive()
                && TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override public void afterCommit() { sendNow(to, subject, heading, message, path); }
            });
            return;
        }
        sendNow(to, subject, heading, message, path);
    }

    private void sendNow(String to, String subject, String heading, String message, String path) {
        String html = "<div style=\"font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#172033\">"
                + "<h2>" + escape(heading) + "</h2><p>" + escape(message) + "</p>"
                + (path == null ? "" : "<p><a href=\"" + escape(frontendLink(path))
                + "\">Open ScaleMint</a></p>")
                + "<p style=\"color:#64748b;font-size:12px\">ScaleMint Media</p></div>";
        try {
            client.post().uri("/emails").header("Authorization", "Bearer " + apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("from", fromEmail, "to", List.of(to), "subject", subject, "html", html))
                    .retrieve().toBodilessEntity();
        } catch (Exception ex) {
            // Email delivery must not roll back a workspace change or block the application.
            log.warn("Could not send Resend email to {} ({}): {}", to, subject, ex.getMessage());
        }
    }

    private String escape(String value) {
        if (value == null) return "";
        return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                .replace("\"", "&quot;").replace("'", "&#39;");
    }
}
