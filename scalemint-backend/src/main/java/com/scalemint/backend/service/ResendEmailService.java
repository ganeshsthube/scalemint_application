package com.scalemint.backend.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.client.RestClient;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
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

    /** Sends one private calendar invitation email with an iCalendar attachment. */
    public MeetingEmailResult sendMeetingInvitation(String to, String subject, String heading,
                                                    List<String> detailLines, String meetingLink,
                                                    String calendarContent, String filename,
                                                    String idempotencyKey) {
        if (to == null || to.isBlank()) return new MeetingEmailResult(false, null, "Recipient email is missing");
        if (apiKey == null || apiKey.isBlank()) {
            return new MeetingEmailResult(false, null, "Resend is not configured (RESEND_API_KEY is missing)");
        }
        StringBuilder html = new StringBuilder("<div style=\"font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#172033\">")
                .append("<h2>").append(escape(heading)).append("</h2>");
        for (String detail : detailLines) html.append("<p style=\"margin:8px 0\">").append(escape(detail)).append("</p>");
        if (meetingLink != null && !meetingLink.isBlank()) {
            html.append("<p><a href=\"").append(escape(meetingLink)).append("\">Join meeting</a></p>");
        }
        html.append("<p style=\"color:#64748b;font-size:12px\">The attached calendar file can be added to your calendar. ScaleMint Media</p></div>");

        Map<String, Object> attachment = Map.of(
                "filename", filename,
                "content", Base64.getEncoder().encodeToString(calendarContent.getBytes(StandardCharsets.UTF_8)),
                "content_type", "text/calendar; charset=utf-8"
        );
        try {
            var response = client.post().uri("/emails")
                    .header("Authorization", "Bearer " + apiKey)
                    .header("Idempotency-Key", idempotencyKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("from", fromEmail, "to", List.of(to), "subject", subject,
                            "html", html.toString(), "attachments", List.of(attachment)))
                    .retrieve().toEntity(String.class);
            String responseBody = response.getBody();
            String emailId = responseBody == null ? null : extractEmailId(responseBody);
            return new MeetingEmailResult(true, emailId, null);
        } catch (Exception ex) {
            String error = ex.getMessage() == null ? "Email delivery failed" : ex.getMessage();
            if (error.length() > 1000) error = error.substring(0, 1000);
            log.warn("Could not send meeting invitation to {} ({}): {}", to, subject, error);
            return new MeetingEmailResult(false, null, error);
        }
    }

    private String extractEmailId(String responseBody) {
        java.util.regex.Matcher matcher = java.util.regex.Pattern.compile("\\\"id\\\"\\s*:\\s*\\\"([^\\\"]+)\\\"").matcher(responseBody);
        return matcher.find() ? matcher.group(1) : null;
    }

    public record MeetingEmailResult(boolean sent, String emailId, String error) {}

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
