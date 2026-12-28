package com.scalemint.backend.service;

import com.scalemint.backend.dto.CreateWorkspaceRequest;
import com.scalemint.backend.dto.UpdateServiceDatesRequest;
import com.scalemint.backend.dto.WorkspaceResponse;
import com.scalemint.backend.dto.WorkspaceWebhookKeyResponse;
import com.scalemint.backend.entity.BusinessWorkspace;
import com.scalemint.backend.entity.Meeting;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.entity.WorkspaceAssignment;
import com.scalemint.backend.repository.BusinessWorkspaceRepository;
import com.scalemint.backend.repository.ChecklistItemRepository;
import com.scalemint.backend.repository.CampaignRepository;
import com.scalemint.backend.repository.CampaignSpendRepository;
import com.scalemint.backend.repository.ClientTeamInvitationRepository;
import com.scalemint.backend.repository.ClientIntakeFormRepository;
import com.scalemint.backend.repository.ClientPaymentRepository;
import com.scalemint.backend.repository.ClientPaymentStatusHistoryRepository;
import com.scalemint.backend.repository.ContractRepository;
import com.scalemint.backend.repository.LeadRepository;
import com.scalemint.backend.repository.LeadStageHistoryRepository;
import com.scalemint.backend.repository.MeetingAttendeeRepository;
import com.scalemint.backend.repository.MeetingRepository;
import com.scalemint.backend.repository.NotificationRepository;
import com.scalemint.backend.repository.PayoutRepository;
import com.scalemint.backend.repository.ServicePauseRepository;
import com.scalemint.backend.repository.TrialRepository;
import com.scalemint.backend.repository.UserRepository;
import com.scalemint.backend.repository.WorkspaceAssignmentRepository;
import com.scalemint.backend.repository.WorkspaceChatMessageRepository;
import com.scalemint.backend.repository.WorkspaceLifecycleHistoryRepository;
import com.scalemint.backend.security.UserPrincipal;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class BusinessWorkspaceService {

    private final BusinessWorkspaceRepository workspaceRepository;
    private final UserRepository userRepository;
    private final WorkspaceAssignmentRepository assignmentRepository;
    private final LeadRepository leadRepository;
    private final LeadStageHistoryRepository leadStageHistoryRepository;
    private final ContractRepository contractRepository;
    private final MeetingRepository meetingRepository;
    private final MeetingAttendeeRepository meetingAttendeeRepository;
    private final NotificationRepository notificationRepository;
    private final ServicePauseRepository servicePauseRepository;
    private final PayoutRepository payoutRepository;
    private final ClientPaymentRepository clientPaymentRepository;
    private final ClientPaymentStatusHistoryRepository clientPaymentStatusHistoryRepository;
    private final ChecklistItemRepository checklistItemRepository;
    private final WorkspaceChatMessageRepository workspaceChatMessageRepository;
    private final TrialRepository trialRepository;
    private final ClientIntakeFormRepository clientIntakeFormRepository;
    private final ClientTeamInvitationRepository clientTeamInvitationRepository;
    private final CampaignRepository campaignRepository;
    private final CampaignSpendRepository campaignSpendRepository;
    private final PasswordEncoder passwordEncoder;
    private final WorkspaceLifecycleService lifecycleService;
    private final WorkspaceLifecycleHistoryRepository lifecycleHistoryRepository;
    private final PayoutService payoutService;

    // @Transactional so the optional client login is all-or-nothing with the workspace itself -
    // if the email's already taken, nothing gets created, instead of leaving an orphaned workspace
    // with no login behind it.
    @Transactional
    public WorkspaceResponse create(CreateWorkspaceRequest request) {
        ZoneId clientZone = parseClientTimeZone(request.getTimeZone());
        if (request.getClientLoginPassword() != null && !request.getClientLoginPassword().isBlank()) {
            if (request.getContactEmail() == null || request.getContactEmail().isBlank()) {
                throw new IllegalArgumentException("A contact email is required to set a client login password");
            }
            if (userRepository.findByEmail(request.getContactEmail()).isPresent()) {
                throw new IllegalArgumentException("An account with this email already exists");
            }
        }

        BusinessWorkspace.BusinessWorkspaceBuilder builder = BusinessWorkspace.builder()
                .businessName(request.getBusinessName())
                .country(request.getCountry())
                .timeZone(clientZone.getId())
                .contactName(request.getContactName())
                .contactEmail(request.getContactEmail())
                .contactPhone(request.getContactPhone())
                .source(request.getSource())
                .createdAt(LocalDateTime.now());

        builder.currency(request.getCurrency());

        if (request.getSalesCloserId() != null) {
            User closer = userRepository.findById(request.getSalesCloserId())
                    .orElseThrow(() -> new EntityNotFoundException("Sales closer not found: " + request.getSalesCloserId()));
            builder.salesCloser(closer);
        }

        BusinessWorkspace saved = workspaceRepository.save(builder.build());
        saved = lifecycleService.changeStage(saved, BusinessWorkspace.LifecycleStage.PROFILE_CREATED, "WORKSPACE_CREATED");

        if (request.getClientLoginPassword() != null && !request.getClientLoginPassword().isBlank()) {
            User clientUser = User.builder()
                    .name(request.getContactName())
                    .email(request.getContactEmail())
                    .passwordHash(passwordEncoder.encode(request.getClientLoginPassword()))
                    .role(User.Role.CLIENT)
                    .workspace(saved)
                    .build();
            userRepository.save(clientUser);
        }

        return new WorkspaceResponse(saved, computeServiceStatus(saved));
    }

    public List<WorkspaceResponse> listForCurrentUser() {
        UserPrincipal principal = currentPrincipal();

        if (principal.getRole() == User.Role.ADMIN) {
            return withServiceStatuses(workspaceRepository.findAll());
        }

        if (principal.getRole() == User.Role.CLIENT) {
            if (principal.getWorkspaceId() == null) {
                return List.of();
            }
            return workspaceRepository.findById(principal.getWorkspaceId())
                    .map(ws -> List.of(new WorkspaceResponse(ws, computeServiceStatus(ws))))
                    .orElse(List.of());
        }

        // Any employee role: union of legacy salesCloser-on-workspace + WorkspaceAssignment rows
        Map<UUID, BusinessWorkspace> byId = new LinkedHashMap<>();

        if (principal.getRole() == User.Role.SALES_CLOSER) {
            workspaceRepository.findBySalesCloserId(principal.getId())
                    .forEach(ws -> byId.put(ws.getId(), ws));
        }

        assignmentRepository.findByEmployeeId(principal.getId()).stream()
                .map(WorkspaceAssignment::getWorkspace)
                .forEach(ws -> byId.put(ws.getId(), ws));

        return withServiceStatuses(List.copyOf(byId.values()));
    }

    private List<WorkspaceResponse> withServiceStatuses(List<BusinessWorkspace> workspaces) {
        return workspaces.stream()
                .map(workspace -> new WorkspaceResponse(workspace, computeServiceStatus(workspace)))
                .toList();
    }

    public WorkspaceResponse getById(UUID id) {
        BusinessWorkspace workspace = workspaceRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + id));
        assertCanAccessWorkspace(id);
        return new WorkspaceResponse(workspace, computeServiceStatus(workspace));
    }

    // Service status explains the paid-service lifecycle independently from the sales pipeline.
    private WorkspaceResponse.ServiceStatus computeServiceStatus(BusinessWorkspace workspace) {
        // An explicit end decision is final and takes precedence over any stale/open pause row.
        if (workspace.getLifecycleStage() == BusinessWorkspace.LifecycleStage.CHURNED
                || workspace.getLifecycleStage() == BusinessWorkspace.LifecycleStage.COMPLETED) {
            return WorkspaceResponse.ServiceStatus.ENDED;
        }

        var activePause = servicePauseRepository.findByWorkspaceIdAndResumedAtIsNull(workspace.getId()).orElse(null);
        if (activePause != null
                && !activePause.getPausedAt().isAfter(LocalDate.now(serviceZone(
                trialRepository.findByWorkspaceId(workspace.getId()).map(com.scalemint.backend.entity.Trial::getTimeZone).orElse(null))))) {
            return WorkspaceResponse.ServiceStatus.PAUSED;
        }

        var trial = trialRepository.findByWorkspaceId(workspace.getId()).orElse(null);
        if (trial != null) {
            if (trial.getOutcome() == com.scalemint.backend.entity.Trial.TrialOutcome.DECLINED) {
                return WorkspaceResponse.ServiceStatus.DECLINED;
            }
            if (trial.getOutcome() == null) {
                boolean monthOneWasReceived = clientPaymentRepository
                        .findByWorkspaceIdAndMonthNumberOrderByCreatedAtAsc(workspace.getId(), 1).stream()
                        .anyMatch(payment -> payment.getStatus() == com.scalemint.backend.entity.ClientPayment.PaymentStatus.RECEIVED);
                // Repair legacy/inconsistent records: a received first service payment is stronger
                // evidence that the trial converted than an old, missing trial outcome value.
                if (monthOneWasReceived) return WorkspaceResponse.ServiceStatus.ACTIVE;
                boolean trialEnded = trial.getEndsAt() != null
                        ? !trial.getEndsAt().isAfter(Instant.now())
                        : !LocalDate.now(serviceZone(trial.getTimeZone())).isBefore(trial.getEndDate());
                return trialEnded ? WorkspaceResponse.ServiceStatus.TRIAL_REVIEW
                        : WorkspaceResponse.ServiceStatus.IN_PROGRESS;
            }
            if (trial.getOutcome() == com.scalemint.backend.entity.Trial.TrialOutcome.CONVERTED) {
                if (workspace.getPaidServiceStartDate() == null) return WorkspaceResponse.ServiceStatus.SCHEDULED;
                if (workspace.getPaidServiceStartDate().isAfter(LocalDate.now(serviceZone(trial.getTimeZone())))) {
                    return WorkspaceResponse.ServiceStatus.SCHEDULED;
                }
                // Once the scheduled start date arrives, fall through to the shared payment
                // checks below. A pending Month 1 invoice must show AWAITING_PAYMENT or
                // PAYMENT_OVERDUE rather than ACTIVE just because the trial was converted.
            }
        }

        ZoneId zone = serviceZone(workspace.getTimeZone());
        LocalDate today = LocalDate.now(zone);
        if (workspace.getPaidServiceStartDate() != null && workspace.getPaidServiceStartDate().isAfter(today)) {
            return WorkspaceResponse.ServiceStatus.SCHEDULED;
        }

        var firstMonthPayments = clientPaymentRepository
                .findByWorkspaceIdAndMonthNumberOrderByCreatedAtAsc(workspace.getId(), 1);
        var firstMonth = firstMonthPayments.stream()
                .filter(payment -> payment.getStatus() == com.scalemint.backend.entity.ClientPayment.PaymentStatus.RECEIVED)
                .findFirst()
                .orElseGet(() -> firstMonthPayments.stream().findFirst().orElse(null));
        if (firstMonth == null) return WorkspaceResponse.ServiceStatus.IN_PROGRESS;

        var latestPayment = clientPaymentRepository.findTopByWorkspaceIdOrderByMonthNumberDesc(workspace.getId()).orElse(firstMonth);
        if (firstMonth.getStatus() == com.scalemint.backend.entity.ClientPayment.PaymentStatus.PENDING) {
            return firstMonth.getDueDate().isBefore(today)
                    ? WorkspaceResponse.ServiceStatus.PAYMENT_OVERDUE
                    : WorkspaceResponse.ServiceStatus.AWAITING_PAYMENT;
        }
        if (latestPayment.getStatus() == com.scalemint.backend.entity.ClientPayment.PaymentStatus.PENDING
                && latestPayment.getDueDate().isBefore(today)) {
            return WorkspaceResponse.ServiceStatus.PAYMENT_OVERDUE;
        }
        return WorkspaceResponse.ServiceStatus.ACTIVE;
    }

    private ZoneId serviceZone(String timeZone) {
        try {
            return timeZone == null ? ZoneId.systemDefault() : ZoneId.of(timeZone);
        } catch (Exception ignored) {
            return ZoneId.systemDefault();
        }
    }

    private void assertCanAccessWorkspace(UUID workspaceId) {
        UserPrincipal principal = currentPrincipal();
        if (principal.getRole() == User.Role.ADMIN) {
            return;
        }
        if (principal.getRole() == User.Role.CLIENT) {
            if (workspaceId.equals(principal.getWorkspaceId())) {
                return;
            }
            throw new org.springframework.security.access.AccessDeniedException("Not authorized for this workspace");
        }
        boolean assigned = assignmentRepository.findByEmployeeId(principal.getId()).stream()
                .anyMatch(a -> a.getWorkspace().getId().equals(workspaceId));
        boolean isLegacySalesCloser = workspaceRepository.findBySalesCloserId(principal.getId()).stream()
                .anyMatch(ws -> ws.getId().equals(workspaceId));
        if (assigned || isLegacySalesCloser) {
            return;
        }
        throw new org.springframework.security.access.AccessDeniedException("Not authorized for this workspace");
    }

    public WorkspaceResponse updateStage(UUID id, BusinessWorkspace.LifecycleStage newStage) {
        BusinessWorkspace workspace = workspaceRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + id));
        assertCanAccessWorkspace(id);
        BusinessWorkspace saved = lifecycleService.changeStage(workspace, newStage, "MANUAL_STAGE_CHANGE");
        return new WorkspaceResponse(saved, computeServiceStatus(saved));
    }

    public WorkspaceResponse updateProfile(UUID id, com.scalemint.backend.dto.UpdateWorkspaceProfileRequest request) {
        BusinessWorkspace workspace = workspaceRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + id));
        if (request.getBusinessName() != null && !request.getBusinessName().isBlank()) {
            workspace.setBusinessName(request.getBusinessName().trim());
        }
        if (request.getCountry() != null && !request.getCountry().isBlank()) {
            workspace.setCountry(request.getCountry().trim());
        }
        if (request.getTimeZone() != null && !request.getTimeZone().isBlank()) {
            workspace.setTimeZone(parseClientTimeZone(request.getTimeZone()).getId());
        }
        if (request.getIndustry() != null && !request.getIndustry().isBlank()) {
            workspace.setIndustry(request.getIndustry().trim());
        }
        if (request.getCurrency() != null) {
            workspace.setCurrency(request.getCurrency());
        }
        if (request.getContactName() != null) {
            workspace.setContactName(request.getContactName().isBlank() ? null : request.getContactName().trim());
        }
        if (request.getContactEmail() != null) {
            workspace.setContactEmail(request.getContactEmail().isBlank() ? null : request.getContactEmail().trim());
        }
        if (request.getContactPhone() != null) {
            workspace.setContactPhone(request.getContactPhone().isBlank() ? null : request.getContactPhone().trim());
        }
        if (request.getSource() != null) {
            workspace.setSource(request.getSource().isBlank() ? null : request.getSource().trim());
        }
        BusinessWorkspace saved = workspaceRepository.save(workspace);
        return new WorkspaceResponse(saved, computeServiceStatus(saved));
    }

    public WorkspaceWebhookKeyResponse getWebhookKey(UUID id) {
        BusinessWorkspace workspace = workspaceRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + id));
        return new WorkspaceWebhookKeyResponse(workspace.getWebhookKey());
    }

    public WorkspaceWebhookKeyResponse generateWebhookKey(UUID id) {
        BusinessWorkspace workspace = workspaceRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + id));
        workspace.setWebhookKey(UUID.randomUUID().toString().replace("-", "") + UUID.randomUUID().toString().replace("-", ""));
        BusinessWorkspace saved = workspaceRepository.save(workspace);
        return new WorkspaceWebhookKeyResponse(saved.getWebhookKey());
    }

    // Irreversible - wipes every record tied to this workspace (leads, meetings, contracts, payouts,
    // the client's login, everything) before removing the workspace row itself, since Postgres would
    // otherwise reject the delete on the first foreign key it hits. Order matters: meeting-level
    // children (attendees, notifications) go before meetings, everything else can go in any order
    // as long as it's before the workspace row.
    @Transactional
    public void delete(UUID id) {
        BusinessWorkspace workspace = workspaceRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + id));

        List<UUID> meetingIds = meetingRepository.findByWorkspaceId(id).stream()
                .map(Meeting::getId)
                .collect(Collectors.toList());
        if (!meetingIds.isEmpty()) {
            notificationRepository.deleteByMeetingIdIn(meetingIds);
            meetingAttendeeRepository.deleteByMeetingIdIn(meetingIds);
        }
        meetingRepository.deleteByWorkspaceId(id);

        workspaceChatMessageRepository.deleteByWorkspaceId(id);
        notificationRepository.deleteByLinkStartingWith("/workspaces/" + id);
        List<UUID> clientAccountIds = java.util.stream.Stream.concat(
                        userRepository.findByWorkspaceIdAndRoleOrderByCreatedAtAsc(id, User.Role.CLIENT).stream(),
                        userRepository.findByWorkspaceIdAndRoleOrderByCreatedAtAsc(id, User.Role.CLIENT_TEAM_MEMBER).stream())
                .map(User::getId)
                .toList();
        if (!clientAccountIds.isEmpty()) notificationRepository.deleteByRecipientIdIn(clientAccountIds);
        // Invitations refer to both this workspace and their inviter. Remove them before
        // removing client/team users so either foreign key cannot block workspace deletion.
        clientTeamInvitationRepository.deleteByWorkspaceId(id);
        lifecycleHistoryRepository.deleteByWorkspaceId(id);
        leadStageHistoryRepository.deleteByWorkspaceId(id);
        leadRepository.deleteByWorkspaceId(id);
        campaignSpendRepository.deleteByCampaign_WorkspaceId(id);
        campaignRepository.deleteByWorkspaceId(id);
        contractRepository.deleteByWorkspaceId(id);
        servicePauseRepository.deleteByWorkspaceId(id);
        payoutRepository.deleteByWorkspaceId(id);
        clientPaymentStatusHistoryRepository.deleteByWorkspaceId(id);
        clientPaymentRepository.deleteByWorkspaceId(id);
        checklistItemRepository.deleteByWorkspaceId(id);
        trialRepository.deleteByWorkspaceId(id);
        clientIntakeFormRepository.deleteByWorkspaceId(id);
        userRepository.deleteByWorkspaceIdAndRole(id, User.Role.CLIENT);
        userRepository.deleteByWorkspaceIdAndRole(id, User.Role.CLIENT_TEAM_MEMBER);
        assignmentRepository.deleteByWorkspaceId(id);

        workspaceRepository.delete(workspace);
    }

    @Transactional
    public WorkspaceResponse updateServiceDates(UUID id, UpdateServiceDatesRequest request) {
        BusinessWorkspace workspace = workspaceRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + id));
        if (request.getPaidServiceStartDate() != null
                && trialRepository.findByWorkspaceId(id)
                .map(com.scalemint.backend.entity.Trial::getOutcome)
                .filter(outcome -> outcome == com.scalemint.backend.entity.Trial.TrialOutcome.DECLINED)
                .isPresent()) {
            throw new IllegalArgumentException("A declined trial has no paid-service start date. Start a new agreement before scheduling paid service.");
        }
        workspace.setMonthlyFee(request.getMonthlyFee());
        workspace.setPaidServiceStartDate(request.getPaidServiceStartDate());
        clientPaymentRepository.findByWorkspaceIdOrderByMonthNumberAsc(id).stream()
                .filter(payment -> payment.getStatus() == com.scalemint.backend.entity.ClientPayment.PaymentStatus.PENDING)
                .forEach(payment -> {
                    if (request.getMonthlyFee() != null) payment.setAmount(request.getMonthlyFee());
                    if (payment.getMonthNumber() == 1 && request.getPaidServiceStartDate() != null) {
                        payment.setDueDate(request.getPaidServiceStartDate());
                    }
                    clientPaymentRepository.save(payment);
                });
        BusinessWorkspace saved = workspaceRepository.save(workspace);
        payoutService.generateForWorkspace(saved);
        return new WorkspaceResponse(saved, computeServiceStatus(saved));
    }

    private UserPrincipal currentPrincipal() {
        return (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }

    private ZoneId parseClientTimeZone(String value) {
        try {
            return ZoneId.of(value);
        } catch (Exception ex) {
            throw new IllegalArgumentException("Choose a valid client time zone, such as America/Toronto");
        }
    }
}
