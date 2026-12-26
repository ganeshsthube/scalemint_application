package com.scalemint.backend.service;

import com.scalemint.backend.entity.BusinessWorkspace;
import com.scalemint.backend.entity.Lead;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.repository.LeadRepository;
import com.scalemint.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

// Batches every lead created since the last run into one email per client, instead of firing
// one email per lead - keeps the client's inbox sane and stays comfortably inside Resend's free
// tier even on a busy day.
@Service
@RequiredArgsConstructor
@Slf4j
public class LeadNotificationService {

    private static final DateTimeFormatter TIME_FORMAT = DateTimeFormatter.ofPattern("MMM d, h:mm a");

    private final LeadRepository leadRepository;
    private final UserRepository userRepository;

    @Value("${resend.api-key}")
    private String resendApiKey;

    @Value("${resend.from-email}")
    private String fromEmail;

    private final RestClient restClient = RestClient.create("https://api.resend.com");

    @Scheduled(fixedRate = 60 * 60 * 1000)
    public void sendPendingLeadDigests() {
        if (resendApiKey == null || resendApiKey.isBlank()) {
            log.info("RESEND_API_KEY not configured - skipping lead digest run");
            return;
        }

        List<Lead> pending = leadRepository.findByNotifiedAtIsNull();
        if (pending.isEmpty()) {
            return;
        }

        Map<BusinessWorkspace, List<Lead>> byWorkspace = pending.stream()
                .collect(Collectors.groupingBy(Lead::getWorkspace));

        for (Map.Entry<BusinessWorkspace, List<Lead>> entry : byWorkspace.entrySet()) {
            sendDigestForWorkspace(entry.getKey(), entry.getValue());
        }
    }

    private void sendDigestForWorkspace(BusinessWorkspace workspace, List<Lead> leads) {
        String recipient = resolveRecipientEmail(workspace);
        if (recipient == null) {
            log.warn("No contact email for workspace {} ({}) - {} lead(s) left unnotified",
                    workspace.getId(), workspace.getBusinessName(), leads.size());
            return;
        }

        try {
            restClient.post()
                    .uri("/emails")
                    .header("Authorization", "Bearer " + resendApiKey)
                    .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                    .body(Map.of(
                            "from", fromEmail,
                            "to", List.of(recipient),
                            "subject", leads.size() == 1
                                    ? "You have 1 new lead"
                                    : "You have " + leads.size() + " new leads",
                            "html", buildDigestHtml(workspace, leads)))
                    .retrieve()
                    .toBodilessEntity();

            java.time.LocalDateTime now = java.time.LocalDateTime.now();
            leads.forEach(lead -> lead.setNotifiedAt(now));
            leadRepository.saveAll(leads);
            log.info("Sent lead digest to {} for workspace {} ({} leads)", recipient, workspace.getBusinessName(), leads.size());
        } catch (Exception e) {
            // Leave notifiedAt unset so these leads are retried on the next run instead of being
            // silently dropped if Resend is briefly down or the key is wrong.
            log.error("Failed to send lead digest for workspace {}: {}", workspace.getId(), e.getMessage());
        }
    }

    // Called right at intake for webhook-sourced leads - a single real-time event doesn't need
    // batching the way CSV-imported leads do, so it skips the hourly job entirely.
    public void notifyImmediately(Lead lead) {
        if (resendApiKey == null || resendApiKey.isBlank()) {
            log.info("RESEND_API_KEY not configured - skipping immediate lead notification");
            return;
        }

        BusinessWorkspace workspace = lead.getWorkspace();
        String recipient = resolveRecipientEmail(workspace);
        if (recipient == null) {
            log.warn("No contact email for workspace {} ({}) - lead {} left unnotified",
                    workspace.getId(), workspace.getBusinessName(), lead.getId());
            return;
        }

        try {
            restClient.post()
                    .uri("/emails")
                    .header("Authorization", "Bearer " + resendApiKey)
                    .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                    .body(Map.of(
                            "from", fromEmail,
                            "to", List.of(recipient),
                            "subject", "You have 1 new lead" + (lead.getQualityFlag() == Lead.QualityFlag.HIGH ? " - high priority" : ""),
                            "html", buildDigestHtml(workspace, List.of(lead))))
                    .retrieve()
                    .toBodilessEntity();

            lead.setNotifiedAt(java.time.LocalDateTime.now());
            leadRepository.save(lead);
            log.info("Sent immediate lead notification to {} for workspace {}", recipient, workspace.getBusinessName());
        } catch (Exception e) {
            log.error("Failed to send immediate lead notification for workspace {}: {}", workspace.getId(), e.getMessage());
        }
    }

    /** Send one email for a CSV import instead of one message per row. */
    public void notifyImmediately(List<Lead> leads) {
        if (resendApiKey == null || resendApiKey.isBlank()) {
            log.info("RESEND_API_KEY not configured - skipping imported lead notification");
            return;
        }
        if (leads == null || leads.isEmpty()) return;

        Map<BusinessWorkspace, List<Lead>> byWorkspace = leads.stream()
                .collect(Collectors.groupingBy(Lead::getWorkspace));
        byWorkspace.forEach(this::sendDigestForWorkspace);
    }

    @org.springframework.transaction.annotation.Transactional(
            propagation = org.springframework.transaction.annotation.Propagation.REQUIRES_NEW)
    public void notifyAfterIntake(java.util.UUID leadId) {
        leadRepository.findById(leadId).ifPresent(this::notifyImmediately);
    }

    private String resolveRecipientEmail(BusinessWorkspace workspace) {
        if (workspace.getContactEmail() != null && !workspace.getContactEmail().isBlank()) {
            return workspace.getContactEmail();
        }
        return userRepository.findByWorkspaceIdAndRole(workspace.getId(), User.Role.CLIENT)
                .map(User::getEmail)
                .orElse(null);
    }

    private String buildDigestHtml(BusinessWorkspace workspace, List<Lead> leads) {
        StringBuilder sb = new StringBuilder();
        sb.append("<h2>").append(leads.size()).append(" new lead").append(leads.size() == 1 ? "" : "s")
                .append(" for ").append(escape(workspace.getBusinessName())).append("</h2><ul>");
        for (Lead lead : leads) {
            sb.append("<li><strong>").append(escape(lead.getName())).append("</strong>");
            if (lead.getPhone() != null && !lead.getPhone().isBlank()) {
                sb.append(" &middot; ").append(escape(lead.getPhone()));
            }
            if (lead.getEmail() != null && !lead.getEmail().isBlank()) {
                sb.append(" &middot; ").append(escape(lead.getEmail()));
            }
            sb.append(" &middot; via ").append(lead.getSource());
            if (lead.getCreatedAt() != null) {
                sb.append(" &middot; ").append(lead.getCreatedAt().format(TIME_FORMAT));
            }
            sb.append("</li>");
        }
        sb.append("</ul><p>Log in to ScaleMint to view full details and follow up.</p>");
        return sb.toString();
    }

    private String escape(String value) {
        if (value == null) return "";
        return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }
}
