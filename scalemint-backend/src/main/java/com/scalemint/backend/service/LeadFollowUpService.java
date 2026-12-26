package com.scalemint.backend.service;

import com.scalemint.backend.dto.CompleteLeadFollowUpRequest;
import com.scalemint.backend.dto.CreateLeadFollowUpRequest;
import com.scalemint.backend.dto.LeadFollowUpResponse;
import com.scalemint.backend.dto.UpdateLeadFollowUpRequest;
import com.scalemint.backend.entity.Lead;
import com.scalemint.backend.entity.LeadContactAttempt;
import com.scalemint.backend.entity.LeadFollowUp;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.repository.LeadContactAttemptRepository;
import com.scalemint.backend.repository.LeadFollowUpRepository;
import com.scalemint.backend.repository.LeadRepository;
import com.scalemint.backend.repository.UserRepository;
import com.scalemint.backend.repository.WorkspaceAssignmentRepository;
import com.scalemint.backend.security.UserPrincipal;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class LeadFollowUpService {

    private final LeadRepository leadRepository;
    private final LeadFollowUpRepository followUpRepository;
    private final LeadContactAttemptRepository contactAttemptRepository;
    private final WorkspaceAssignmentRepository assignmentRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    @Transactional(readOnly = true)
    public List<LeadFollowUpResponse> list(UUID workspaceId, UUID leadId) {
        Lead lead = authorizedLead(workspaceId, leadId);
        return followUpRepository.findByLeadIdOrderByCreatedAtDescIdDesc(lead.getId()).stream()
                .map(LeadFollowUpResponse::new).toList();
    }

    @Transactional
    public LeadFollowUpResponse create(UUID workspaceId, UUID leadId, CreateLeadFollowUpRequest request) {
        Lead lead = authorizedLead(workspaceId, leadId);
        if (lead.getStage() == Lead.LeadStage.WON || lead.getStage() == Lead.LeadStage.LOST) {
            throw new IllegalArgumentException("Won or lost leads cannot have an active follow-up");
        }
        if (followUpRepository.findFirstByLeadIdAndStatusOrderByCreatedAtDesc(leadId, LeadFollowUp.Status.OPEN).isPresent()) {
            throw new IllegalArgumentException("Complete or reschedule the current follow-up first");
        }
        User assignee = request.assignedToId() == null
                ? defaultAssignee(lead)
                : eligibleAssignee(lead, request.assignedToId());
        LeadFollowUp followUp = followUpRepository.save(LeadFollowUp.builder()
                .lead(lead)
                .action(request.action().trim())
                .dueAt(request.dueAt())
                .assignedTo(assignee)
                .build());
        syncLeadProjection(lead, followUp);
        return new LeadFollowUpResponse(followUp);
    }

    @Transactional
    public LeadFollowUpResponse update(UUID followUpId, UpdateLeadFollowUpRequest request) {
        LeadFollowUp followUp = followUpRepository.findById(followUpId)
                .orElseThrow(() -> new EntityNotFoundException("Follow-up not found"));
        Lead lead = authorizedLead(followUp.getLead().getWorkspace().getId(), followUp.getLead().getId());
        if (followUp.getStatus() != LeadFollowUp.Status.OPEN) {
            throw new IllegalArgumentException("Only an open follow-up can be changed");
        }
        if (request.action() != null) {
            if (request.action().isBlank()) throw new IllegalArgumentException("Follow-up action cannot be blank");
            followUp.setAction(request.action().trim());
        }
        if (request.dueAt() != null && !request.dueAt().equals(followUp.getDueAt())) {
            followUp.setDueAt(request.dueAt());
            followUp.setReminderSentAt(null);
        }
        if (request.clearAssignee()) {
            followUp.setAssignedTo(null);
        } else if (request.assignedToId() != null) {
            followUp.setAssignedTo(eligibleAssignee(lead, request.assignedToId()));
        }
        syncLeadProjection(lead, followUp);
        return new LeadFollowUpResponse(followUpRepository.save(followUp));
    }

    @Transactional
    public LeadFollowUpResponse complete(UUID followUpId, CompleteLeadFollowUpRequest request) {
        LeadFollowUp followUp = followUpRepository.findById(followUpId)
                .orElseThrow(() -> new EntityNotFoundException("Follow-up not found"));
        Lead lead = authorizedLead(followUp.getLead().getWorkspace().getId(), followUp.getLead().getId());
        if (followUp.getStatus() != LeadFollowUp.Status.OPEN) {
            throw new IllegalArgumentException("This follow-up is already closed");
        }
        User actor = currentUser();
        Instant now = Instant.now();
        followUp.setStatus(LeadFollowUp.Status.COMPLETED);
        followUp.setOutcome(request.outcome());
        followUp.setContactMethod(request.contactMethod());
        followUp.setCompletionNote(blankToNull(request.note()));
        followUp.setCompletedAt(now);
        followUp.setCompletedBy(actor);
        if (request.contactMethod() != null) {
            contactAttemptRepository.save(LeadContactAttempt.builder()
                    .lead(lead)
                    .createdBy(actor)
                    .method(request.contactMethod())
                    .outcome(toContactOutcome(request.outcome()))
                    .note(blankToNull(request.note()))
                    .build());
            if (lead.getFirstContactedAt() == null) {
                lead.setFirstContactedAt(LocalDateTime.ofInstant(now, ZoneId.systemDefault()));
            }
        }
        clearLeadProjection(lead);
        return new LeadFollowUpResponse(followUpRepository.save(followUp));
    }

    @Transactional
    public void closeOpenForTerminalLead(Lead lead, Lead.LeadStage terminalStage, User actor) {
        if (terminalStage != Lead.LeadStage.WON && terminalStage != Lead.LeadStage.LOST) return;
        List<LeadFollowUp> open = followUpRepository.findByLeadIdAndStatus(lead.getId(), LeadFollowUp.Status.OPEN);
        Instant now = Instant.now();
        open.forEach(followUp -> {
            followUp.setStatus(LeadFollowUp.Status.CANCELLED);
            followUp.setCancelledAt(now);
            followUp.setCancelledBy(actor);
            followUp.setCancellationReason("Lead marked " + terminalStage.name().toLowerCase());
        });
        if (!open.isEmpty()) followUpRepository.saveAll(open);
        clearLeadProjection(lead);
    }

    @Transactional
    @Scheduled(fixedRateString = "${SCALEMINT_LEAD_FOLLOWUP_REMINDER_MS:900000}")
    public void notifyDueFollowUps() {
        Instant now = Instant.now();
        List<LeadFollowUp> due = followUpRepository.findByStatusAndDueAtLessThanEqualAndReminderSentAtIsNull(
                LeadFollowUp.Status.OPEN, now);
        for (LeadFollowUp followUp : due) {
            Lead lead = followUp.getLead();
            if (lead.getStage() == Lead.LeadStage.WON || lead.getStage() == Lead.LeadStage.LOST) {
                followUp.setStatus(LeadFollowUp.Status.CANCELLED);
                followUp.setCancelledAt(now);
                followUp.setCancellationReason("Lead is closed");
                clearLeadProjection(lead);
                continue;
            }
            Map<UUID, User> recipients = new LinkedHashMap<>();
            userRepository.findByWorkspaceIdAndRole(lead.getWorkspace().getId(), User.Role.CLIENT)
                    .ifPresent(client -> recipients.put(client.getId(), client));
            if (followUp.getAssignedTo() != null) {
                recipients.put(followUp.getAssignedTo().getId(), followUp.getAssignedTo());
            }
            if (!recipients.isEmpty()) {
                String link = "/workspaces/" + lead.getWorkspace().getId() + "/leads?lead=" + lead.getId();
                notificationService.notifyAll(List.copyOf(recipients.values()),
                        "Follow-up due: " + followUp.getAction() + " · " + lead.getName(), link);
            }
            followUp.setReminderSentAt(now);
        }
        if (!due.isEmpty()) followUpRepository.saveAll(due);
    }

    private Lead authorizedLead(UUID workspaceId, UUID leadId) {
        UserPrincipal principal = principal();
        if (principal.getRole() == User.Role.ADMIN) {
            // Admins can work across all workspaces.
        } else if ((principal.getRole() == User.Role.CLIENT || principal.getRole() == User.Role.CLIENT_TEAM_MEMBER)
                && workspaceId.equals(principal.getWorkspaceId())) {
            // Clients can work only in their own workspace.
        } else if (principal.getRole() == User.Role.SALES_CLOSER) {
            throw new AccessDeniedException("Sales closers don't have access to leads");
        } else {
            boolean assigned = assignmentRepository.findByEmployeeId(principal.getId()).stream()
                    .anyMatch(assignment -> assignment.getWorkspace().getId().equals(workspaceId));
            if (!assigned) throw new AccessDeniedException("Not authorized for this workspace's leads");
        }
        return leadRepository.findById(leadId)
                .filter(lead -> lead.getWorkspace().getId().equals(workspaceId))
                .orElseThrow(() -> new EntityNotFoundException("Lead not found"));
    }

    private User defaultAssignee(Lead lead) {
        UserPrincipal actor = principal();
        if (actor.getRole() == User.Role.CLIENT_TEAM_MEMBER
                && lead.getWorkspace().getId().equals(actor.getWorkspaceId())) {
            return userRepository.findById(actor.getId()).filter(User::isEnabled).orElse(null);
        }
        if (lead.getOwnerId() != null) {
            try { return eligibleAssignee(lead, lead.getOwnerId()); }
            catch (IllegalArgumentException ignored) { /* fall back to the responsible client */ }
        }
        return userRepository.findByWorkspaceIdAndRole(lead.getWorkspace().getId(), User.Role.CLIENT).orElse(null);
    }

    private User eligibleAssignee(Lead lead, UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Select an eligible lead owner"));
        if (user.getRole() == User.Role.CLIENT && user.getWorkspace() != null
                && lead.getWorkspace().getId().equals(user.getWorkspace().getId())) return user;
        if (user.getRole() == User.Role.CLIENT_TEAM_MEMBER && user.isEnabled() && user.getWorkspace() != null
                && lead.getWorkspace().getId().equals(user.getWorkspace().getId())) return user;
        User.Role actorRole = principal().getRole();
        boolean actorCanAssignAgencyBuyer = actorRole != User.Role.CLIENT && actorRole != User.Role.CLIENT_TEAM_MEMBER;
        boolean assignedMediaBuyer = actorCanAssignAgencyBuyer && user.getRole() == User.Role.MEDIA_BUYER
                && assignmentRepository.findByWorkspaceId(lead.getWorkspace().getId()).stream()
                .anyMatch(assignment -> assignment.getEmployee().getId().equals(userId));
        if (assignedMediaBuyer) return user;
        throw new IllegalArgumentException("Choose the client or an assigned media buyer");
    }

    private void syncLeadProjection(Lead lead, LeadFollowUp followUp) {
        lead.setNextAction(followUp.getAction());
        lead.setFollowUpAt(followUp.getDueAt());
        lead.setFollowUpReminderSentAt(followUp.getReminderSentAt());
        leadRepository.save(lead);
    }

    private void clearLeadProjection(Lead lead) {
        lead.setNextAction(null);
        lead.setFollowUpAt(null);
        lead.setFollowUpReminderSentAt(null);
        leadRepository.save(lead);
    }

    private LeadContactAttempt.Outcome toContactOutcome(LeadFollowUp.Outcome outcome) {
        return switch (outcome) {
            case NO_ANSWER -> LeadContactAttempt.Outcome.NO_ANSWER;
            case LEFT_VOICEMAIL -> LeadContactAttempt.Outcome.LEFT_VOICEMAIL;
            case SPOKE_WITH_LEAD -> LeadContactAttempt.Outcome.CONNECTED;
            case MESSAGE_SENT -> LeadContactAttempt.Outcome.MESSAGE_SENT;
            case REPLIED -> LeadContactAttempt.Outcome.REPLIED;
            case APPOINTMENT_BOOKED -> LeadContactAttempt.Outcome.APPOINTMENT_BOOKED;
            default -> LeadContactAttempt.Outcome.OTHER;
        };
    }

    private User currentUser() {
        return userRepository.findById(principal().getId())
                .orElseThrow(() -> new EntityNotFoundException("Current user not found"));
    }

    private UserPrincipal principal() {
        return (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }

    private String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
