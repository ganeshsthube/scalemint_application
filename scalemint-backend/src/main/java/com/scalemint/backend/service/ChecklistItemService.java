package com.scalemint.backend.service;

import com.scalemint.backend.dto.ChecklistItemResponse;
import com.scalemint.backend.domain.ClientIntakeReadiness;
import com.scalemint.backend.entity.BusinessWorkspace;
import com.scalemint.backend.entity.ChecklistItem;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.repository.BusinessWorkspaceRepository;
import com.scalemint.backend.repository.ChecklistItemRepository;
import com.scalemint.backend.repository.ChecklistStepCheckRepository;
import com.scalemint.backend.repository.ClientIntakeFormRepository;
import com.scalemint.backend.repository.ClientPaymentRepository;
import com.scalemint.backend.repository.UserRepository;
import com.scalemint.backend.repository.TrialRepository;
import com.scalemint.backend.repository.WorkspaceAssignmentRepository;
import com.scalemint.backend.security.UserPrincipal;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ChecklistItemService {

    private static final String TRIAL_STARTED_STEP = "Trial started";

    private final ChecklistItemRepository checklistItemRepository;
    private final ChecklistStepCheckRepository checklistStepCheckRepository;
    private final ClientIntakeFormRepository intakeFormRepository;
    private final ClientPaymentRepository clientPaymentRepository;
    private final BusinessWorkspaceRepository workspaceRepository;
    private final WorkspaceAssignmentRepository assignmentRepository;
    private final UserRepository userRepository;
    private final TrialRepository trialRepository;
    private final WorkspaceLifecycleService lifecycleService;
    private final NotificationService notificationService;
    private final ResendEmailService emailService;

    @Transactional
    public synchronized List<ChecklistItemResponse> getForWorkspace(UUID workspaceId) {
        assertCanAccessWorkspace(workspaceId);
        // Sales closers can see the full checklist (and complete the Client info step - they're
        // often the one who gathered that info on the closing call) same as any other assigned
        // employee role; assertCanAccessWorkspace above already requires an assignment to get here.
        List<ChecklistItem> items = checklistItemRepository.findByWorkspaceIdOrderBySortOrderAsc(workspaceId);
        if (items.isEmpty()) {
            items = seedStandardChecklist(workspaceId);
        } else {
            items = ensureLaunchConfirmationSteps(workspaceId, items);
        }
        items = ensureTrialStartedStep(workspaceId, items);
        return items.stream().map(ChecklistItemResponse::new).collect(Collectors.toList());
    }

    @Transactional
    public void assertTrialCanStart(UUID workspaceId) {
        getForWorkspace(workspaceId); // Also seeds/repairs the canonical ordered checklist when needed.
        List<ChecklistItem> items = checklistItemRepository.findByWorkspaceIdOrderBySortOrderAsc(workspaceId);
        int trialIndex = indexOf(items, TRIAL_STARTED_STEP);
        if (trialIndex < 0) throw new IllegalArgumentException("The Trial started checklist step is missing");
        assertPreviousStepsResolved(items, trialIndex);
    }

    @Transactional
    public void assertTrialDecisionCanBeRecorded(UUID workspaceId) {
        getForWorkspace(workspaceId);
        List<ChecklistItem> items = checklistItemRepository.findByWorkspaceIdOrderBySortOrderAsc(workspaceId);
        int trialIndex = indexOf(items, TRIAL_STARTED_STEP);
        if (trialIndex < 0 || items.get(trialIndex).getStatus() != ChecklistItem.ItemStatus.DONE) {
            throw new IllegalArgumentException("Record the first ad delivery and complete the Trial started checklist step before choosing Continue or Decline");
        }
    }

    @Transactional
    public ChecklistItemResponse updateStatus(UUID itemId, ChecklistItem.ItemStatus newStatus) {
        if (newStatus == ChecklistItem.ItemStatus.NOT_APPLICABLE) {
            throw new IllegalArgumentException("Checklist steps can be marked not needed only by the trial-decline flow");
        }
        ChecklistItem item = checklistItemRepository.findById(itemId)
                .orElseThrow(() -> new EntityNotFoundException("Checklist item not found: " + itemId));
        assertCanAccessWorkspace(item.getWorkspace().getId());

        List<ChecklistItem> orderedSteps = checklistItemRepository.findByWorkspaceIdOrderBySortOrderAsc(item.getWorkspace().getId());
        int currentIndex = -1;
        for (int i = 0; i < orderedSteps.size(); i++) {
            if (orderedSteps.get(i).getId().equals(itemId)) {
                currentIndex = i;
                break;
            }
        }
        if (newStatus == ChecklistItem.ItemStatus.DONE) {
            assertPreviousStepsResolved(orderedSteps, currentIndex);
        } else if (newStatus == ChecklistItem.ItemStatus.PENDING) {
            for (int i = currentIndex + 1; i < orderedSteps.size(); i++) {
                if (orderedSteps.get(i).getStatus() != ChecklistItem.ItemStatus.PENDING) {
                    throw new IllegalArgumentException("Reopen later checklist steps first, starting with: " + orderedSteps.get(i).getItemName());
                }
            }
        }

        boolean postTrialContinuationStep = item.getItemName().equals("Partnership contract signed")
                || item.getItemName().equals("First month payment received");
        if (newStatus == ChecklistItem.ItemStatus.DONE && postTrialContinuationStep
                && trialRepository.findByWorkspaceId(item.getWorkspace().getId())
                .map(com.scalemint.backend.entity.Trial::getOutcome)
                .filter(outcome -> outcome == com.scalemint.backend.entity.Trial.TrialOutcome.CONVERTED)
                .isEmpty()) {
            throw new IllegalArgumentException("This step is available only after the client chooses to continue after the trial");
        }

        if (newStatus == ChecklistItem.ItemStatus.DONE
                && item.getStepType() == ChecklistItem.StepType.INTAKE_FORM) {
            List<String> missing = intakeFormRepository.findByWorkspaceId(item.getWorkspace().getId())
                    .map(ClientIntakeReadiness::missingRequiredInformation)
                    .orElseGet(() -> ClientIntakeReadiness.missingRequiredInformation(null));
            if (!missing.isEmpty()) {
                throw new IllegalArgumentException("Complete the client brief before marking this step done: "
                        + String.join(", ", missing));
            }
        }

        if (newStatus == ChecklistItem.ItemStatus.DONE
                && TRIAL_STARTED_STEP.equals(item.getItemName())
                && trialRepository.findByWorkspaceId(item.getWorkspace().getId()).isEmpty()) {
            throw new IllegalArgumentException("Record the first ad delivery date and time before completing this step");
        }

        if (newStatus == ChecklistItem.ItemStatus.DONE
                && "First month payment received".equals(item.getItemName())
                && clientPaymentRepository.findByWorkspaceIdAndMonthNumber(
                        item.getWorkspace().getId(), 1)
                .filter(payment -> payment.getStatus() == com.scalemint.backend.entity.ClientPayment.PaymentStatus.RECEIVED)
                .isEmpty()) {
            throw new IllegalArgumentException("Mark the Month 1 client payment as received first. This checklist step follows the payment record.");
        }

        if (newStatus == ChecklistItem.ItemStatus.DONE
                && ("Pre-launch checks complete".equals(item.getItemName())
                || "Lead follow-up plan confirmed".equals(item.getItemName()))) {
            int requiredChecks = ChecklistStepCheckService.requiredCheckCount(item.getItemName());
            List<com.scalemint.backend.entity.ChecklistStepCheck> savedChecks =
                    checklistStepCheckRepository.findByChecklistItemId(item.getId());
            if (savedChecks.size() != requiredChecks || savedChecks.stream().anyMatch(check -> !check.isChecked())) {
                throw new IllegalArgumentException("Complete every detailed check in this milestone before marking it done.");
            }
        }

        User.Role role = currentPrincipal().getRole();
        boolean clientCanConfirm = item.getResponsibleParty() == ChecklistItem.ResponsibleParty.CLIENT
                && role == User.Role.CLIENT;
        boolean assignedEmployeeCanComplete = role != User.Role.ADMIN && role != User.Role.CLIENT
                && item.getResponsibleParty() == ChecklistItem.ResponsibleParty.EMPLOYEE;
        boolean mediaBuyerCanRecordTrial = role == User.Role.MEDIA_BUYER
                && TRIAL_STARTED_STEP.equals(item.getItemName());
        boolean mediaBuyerCanCompleteLaunchReadiness = role == User.Role.MEDIA_BUYER
                && ("Pre-launch checks complete".equals(item.getItemName())
                || "Lead follow-up plan confirmed".equals(item.getItemName()));
        boolean salesCloserCanCompleteIntake = role == User.Role.SALES_CLOSER
                && item.getStepType() == ChecklistItem.StepType.INTAKE_FORM;
        boolean clientCanCompleteIntake = role == User.Role.CLIENT
                && item.getStepType() == ChecklistItem.StepType.INTAKE_FORM;
        if (role != User.Role.ADMIN && !clientCanConfirm && !assignedEmployeeCanComplete
                && !mediaBuyerCanRecordTrial && !mediaBuyerCanCompleteLaunchReadiness
                && !salesCloserCanCompleteIntake && !clientCanCompleteIntake) {
            throw new AccessDeniedException("Only ScaleMint admin can update this step's status");
        }

        ChecklistItem.ItemStatus previousStatus = item.getStatus();
        item.setStatus(newStatus);
        if (newStatus == ChecklistItem.ItemStatus.DONE) {
            item.setCompletedAt(LocalDateTime.now());
            UserPrincipal principal = currentPrincipal();
            userRepository.findById(principal.getId()).ifPresent(item::setCompletedBy);
        } else {
            item.setCompletedAt(null);
            item.setCompletedBy(null);
        }

        ChecklistItem saved = checklistItemRepository.save(item);
        if (newStatus == ChecklistItem.ItemStatus.DONE) {
            advanceWorkspaceStageFromChecklist(saved);
            if (previousStatus != ChecklistItem.ItemStatus.DONE) notifyChecklistMilestone(saved, role);
        }
        return new ChecklistItemResponse(saved);
    }

    @Transactional
    public void markPaidServiceStepsNotApplicable(UUID workspaceId) {
        checklistItemRepository.findByWorkspaceIdOrderBySortOrderAsc(workspaceId).stream()
                .filter(item -> "Partnership contract signed".equals(item.getItemName())
                        || "First month payment received".equals(item.getItemName()))
                .filter(item -> item.getStatus() != ChecklistItem.ItemStatus.DONE)
                .forEach(item -> {
                    item.setStatus(ChecklistItem.ItemStatus.NOT_APPLICABLE);
                    item.setCompletedAt(null);
                    item.setCompletedBy(null);
                });
    }

    private int indexOf(List<ChecklistItem> items, String itemName) {
        for (int i = 0; i < items.size(); i++) {
            if (itemName.equals(items.get(i).getItemName())) return i;
        }
        return -1;
    }

    private void assertPreviousStepsResolved(List<ChecklistItem> orderedSteps, int currentIndex) {
        for (int i = 0; i < currentIndex; i++) {
            ChecklistItem previous = orderedSteps.get(i);
            if (previous.getStatus() != ChecklistItem.ItemStatus.DONE
                    && previous.getStatus() != ChecklistItem.ItemStatus.NOT_APPLICABLE) {
                throw new IllegalArgumentException("Complete the previous checklist step first: " + previous.getItemName());
            }
        }
    }

    private void notifyChecklistMilestone(ChecklistItem item, User.Role actorRole) {
        BusinessWorkspace workspace = item.getWorkspace();
        String workspaceLink = "/workspaces/" + workspace.getId();
        String itemName = item.getItemName();
        if (actorRole == User.Role.CLIENT) {
            String message = "Client completed “" + itemName + "” for " + workspace.getBusinessName() + ".";
            List<User> team = new ArrayList<>(userRepository.findByRole(User.Role.ADMIN));
            assignmentRepository.findByWorkspaceId(workspace.getId()).stream()
                    .map(assignment -> assignment.getEmployee()).forEach(team::add);
            notificationService.notifyAll(team.stream().distinct().toList(), message, workspaceLink);
            for (User employee : team.stream().distinct().toList()) {
                if (employee.getRole() != User.Role.ADMIN) {
                    emailService.sendNotice(employee.getEmail(), "Client completed an onboarding step",
                            "Client action completed", message, workspaceLink);
                }
            }
            return;
        }

        if ("Website built".equals(itemName) || "Google Business Profile set up".equals(itemName)) {
            User client = userRepository.findByWorkspaceIdAndRole(workspace.getId(), User.Role.CLIENT).orElse(null);
            if (client == null) return;
            String message = itemName + " is complete for " + workspace.getBusinessName() + ".";
            List<User> audience = new ArrayList<>();
            audience.add(client);
            audience.addAll(userRepository.findByRole(User.Role.ADMIN));
            notificationService.notifyAll(audience, message, workspaceLink);
            String recipient = workspace.getContactEmail() == null || workspace.getContactEmail().isBlank()
                    ? client.getEmail() : workspace.getContactEmail();
            emailService.sendNotice(recipient, "ScaleMint onboarding update: " + itemName,
                    "An onboarding milestone is complete", message, workspaceLink);
        }
    }

    private List<ChecklistItem> seedStandardChecklist(UUID workspaceId) {
        BusinessWorkspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));

        List<ChecklistItem> standard = List.of(
                step(workspace, 1, "Sales call completed", "Strategy call held, services and pricing explained.",
                        BusinessWorkspace.LifecycleStage.CALL_COMPLETED, ChecklistItem.ResponsibleParty.ADMIN,
                        ChecklistItem.StepType.CALL),
                step(workspace, 2, "Client info collected", "Collect and confirm the business, service, website, and Google presence details the team needs to begin delivery.",
                        BusinessWorkspace.LifecycleStage.TRIAL_SETUP, ChecklistItem.ResponsibleParty.ADMIN,
                        ChecklistItem.StepType.INTAKE_FORM),
                step(workspace, 3, "Website built", "Client website designed and published.",
                        BusinessWorkspace.LifecycleStage.TRIAL_SETUP, ChecklistItem.ResponsibleParty.EMPLOYEE,
                        ChecklistItem.StepType.GENERIC),
                step(workspace, 4, "Google Business Profile set up", "GBP created, verified, and optimized.",
                        BusinessWorkspace.LifecycleStage.TRIAL_SETUP, ChecklistItem.ResponsibleParty.EMPLOYEE,
                        ChecklistItem.StepType.GENERIC),
                step(workspace, 5, "Trial agreement signed", "Lightweight pre-trial agreement signed by the client.",
                        BusinessWorkspace.LifecycleStage.TRIAL_AGREEMENT_SIGNED, ChecklistItem.ResponsibleParty.CLIENT,
                        ChecklistItem.StepType.CONTRACT),
                step(workspace, 6, "Ad account connected", "Client granted partner access to their Meta/Google ad account.",
                        BusinessWorkspace.LifecycleStage.TRIAL_SETUP, ChecklistItem.ResponsibleParty.ADMIN,
                        ChecklistItem.StepType.GENERIC),
                step(workspace, 7, TRIAL_STARTED_STEP, "Confirm the first ad delivery was observed. Record the trial date separately in Service Tracking.",
                        BusinessWorkspace.LifecycleStage.TRIAL_ACTIVE, ChecklistItem.ResponsibleParty.ADMIN,
                        ChecklistItem.StepType.GENERIC),
                step(workspace, 8, "Pre-launch checks complete", "Verify Meta Page/ad account access, the client’s US$20-$50/day budget and billing, approved website/form, privacy notice and disclosures, and a successful test lead with client alert in ScaleMint.",
                        BusinessWorkspace.LifecycleStage.TRIAL_SETUP, ChecklistItem.ResponsibleParty.ADMIN,
                        ChecklistItem.StepType.GENERIC),
                step(workspace, 9, "Lead follow-up plan confirmed", "Client confirms their team knows who will contact new leads and how to record follow-up outcomes in ScaleMint.",
                        BusinessWorkspace.LifecycleStage.TRIAL_SETUP, ChecklistItem.ResponsibleParty.CLIENT,
                        ChecklistItem.StepType.GENERIC),
                step(workspace, 10, "Partnership contract signed", "Full service agreement signed by the client after the trial.",
                        BusinessWorkspace.LifecycleStage.CONTRACT_SIGNED, ChecklistItem.ResponsibleParty.CLIENT,
                        ChecklistItem.StepType.CONTRACT),
                step(workspace, 11, "First month payment received", "Initial paid-service invoice collected.",
                        BusinessWorkspace.LifecycleStage.ACTIVE_CLIENT, ChecklistItem.ResponsibleParty.ADMIN,
                        ChecklistItem.StepType.GENERIC)
        );

        List<ChecklistItem> saved = new ArrayList<>();
        standard.forEach(item -> saved.add(checklistItemRepository.save(item)));
        return saved;
    }

    private List<ChecklistItem> ensureLaunchConfirmationSteps(UUID workspaceId, List<ChecklistItem> items) {
        BusinessWorkspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));
        boolean launchChecksPresent = items.stream().anyMatch(item -> "Pre-launch checks complete".equals(item.getItemName()));
        boolean clientConfirmationPresent = items.stream().anyMatch(item -> "Lead follow-up plan confirmed".equals(item.getItemName()));
        if (launchChecksPresent && clientConfirmationPresent) {
            return items;
        }

        if (!launchChecksPresent) {
            insertChecklistStep(workspaceId, items, 7,
                    step(workspace, 8, "Pre-launch checks complete", "Verify Meta Page/ad account access, the client’s US$20-$50/day budget and billing, approved website/form, privacy notice and disclosures, and a successful test lead with client alert in ScaleMint.",
                            BusinessWorkspace.LifecycleStage.TRIAL_SETUP, ChecklistItem.ResponsibleParty.ADMIN,
                            ChecklistItem.StepType.GENERIC));
        }
        items = checklistItemRepository.findByWorkspaceIdOrderBySortOrderAsc(workspaceId);
        if (!clientConfirmationPresent) {
            insertChecklistStep(workspaceId, items, 8,
                    step(workspace, 8, "Lead follow-up plan confirmed", "Client confirms their team knows who will contact new leads and how to record follow-up outcomes in ScaleMint.",
                            BusinessWorkspace.LifecycleStage.TRIAL_SETUP, ChecklistItem.ResponsibleParty.CLIENT,
                            ChecklistItem.StepType.GENERIC));
        }
        return checklistItemRepository.findByWorkspaceIdOrderBySortOrderAsc(workspaceId);
    }

    private List<ChecklistItem> ensureTrialStartedStep(UUID workspaceId, List<ChecklistItem> items) {
        ChecklistItem trialStarted = items.stream()
                .filter(item -> TRIAL_STARTED_STEP.equals(item.getItemName()))
                .findFirst().orElse(null);
        if (trialStarted == null) {
            BusinessWorkspace workspace = workspaceRepository.findById(workspaceId)
                    .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));
            insertChecklistStep(workspaceId, items, 9,
                    step(workspace, 9, TRIAL_STARTED_STEP,
                            "Confirm the first ad delivery was observed. Record the trial date separately in Service Tracking.",
                            BusinessWorkspace.LifecycleStage.TRIAL_ACTIVE, ChecklistItem.ResponsibleParty.ADMIN,
                            ChecklistItem.StepType.GENERIC));
            items = checklistItemRepository.findByWorkspaceIdOrderBySortOrderAsc(workspaceId);
            trialStarted = items.stream().filter(item -> TRIAL_STARTED_STEP.equals(item.getItemName())).findFirst().orElseThrow();
        } else if (!Integer.valueOf(9).equals(trialStarted.getSortOrder())) {
            Integer oldOrder = trialStarted.getSortOrder();
            UUID trialStartedId = trialStarted.getId();
            if (oldOrder < 9) {
                items.stream()
                        .filter(item -> !item.getId().equals(trialStartedId))
                        .filter(item -> item.getSortOrder() > oldOrder && item.getSortOrder() <= 9)
                        .forEach(item -> item.setSortOrder(item.getSortOrder() - 1));
            } else {
                items.stream()
                        .filter(item -> !item.getId().equals(trialStartedId))
                        .filter(item -> item.getSortOrder() >= 9 && item.getSortOrder() < oldOrder)
                        .forEach(item -> item.setSortOrder(item.getSortOrder() + 1));
            }
            trialStarted.setSortOrder(9);
            trialStarted.setStage(BusinessWorkspace.LifecycleStage.TRIAL_ACTIVE);
            checklistItemRepository.saveAll(items);
            items = checklistItemRepository.findByWorkspaceIdOrderBySortOrderAsc(workspaceId);
            trialStarted = items.stream().filter(item -> TRIAL_STARTED_STEP.equals(item.getItemName())).findFirst().orElseThrow();
        } else if (trialStarted.getStage() != BusinessWorkspace.LifecycleStage.TRIAL_ACTIVE) {
            trialStarted.setStage(BusinessWorkspace.LifecycleStage.TRIAL_ACTIVE);
            checklistItemRepository.save(trialStarted);
        }
        return items;
    }

    private void insertChecklistStep(UUID workspaceId, List<ChecklistItem> items, int sortOrder, ChecklistItem newItem) {
        List<ChecklistItem> shifted = items.stream()
                .filter(item -> item.getSortOrder() >= sortOrder)
                .sorted((left, right) -> right.getSortOrder().compareTo(left.getSortOrder()))
                .toList();
        shifted.forEach(item -> item.setSortOrder(item.getSortOrder() + 1));
        checklistItemRepository.saveAll(shifted);
        newItem.setSortOrder(sortOrder);
        checklistItemRepository.save(newItem);
    }

    private ChecklistItem step(BusinessWorkspace workspace, int order, String name, String description,
                                BusinessWorkspace.LifecycleStage stage, ChecklistItem.ResponsibleParty responsible,
                                ChecklistItem.StepType stepType) {
        return ChecklistItem.builder()
                .workspace(workspace)
                .sortOrder(order)
                .itemName(name)
                .description(description)
                .stage(stage)
                .responsibleParty(responsible)
                .stepType(stepType)
                .status(ChecklistItem.ItemStatus.PENDING)
                .build();
    }

    private void advanceWorkspaceStageFromChecklist(ChecklistItem item) {
        BusinessWorkspace workspace = item.getWorkspace();
        int currentRank = pipelineRank(workspace.getLifecycleStage());
        int targetRank = pipelineRank(item.getStage());
        // A completed step can move the pipeline forward, but completing an older step out
        // of order never moves the workspace backwards. Separate pause/terminal states remain intact.
        if (currentRank >= 0 && targetRank > currentRank) {
            lifecycleService.changeStage(workspace, item.getStage(), "CHECKLIST_STEP_COMPLETED");
        }
    }

    private int pipelineRank(BusinessWorkspace.LifecycleStage stage) {
        return switch (stage) {
            case SOURCED -> 0;
            case CONTACTED -> 1;
            case PROFILE_CREATED -> 2;
            case CALL_SCHEDULED -> 3;
            case CALL_COMPLETED -> 4;
            case TRIAL_AGREEMENT_SIGNED -> 5;
            case TRIAL_SETUP -> 6;
            case TRIAL_ACTIVE -> 7;
            case TRIAL_ENDED -> 8;
            case CONTRACT_SENT -> 9;
            case CONTRACT_SIGNED -> 10;
            case ACTIVE_CLIENT -> 11;
            case PAUSED, CHURNED, COMPLETED, DECLINED -> -1;
        };
    }

    private void assertCanAccessWorkspace(UUID workspaceId) {
        UserPrincipal principal = currentPrincipal();
        if (principal.getRole() == User.Role.ADMIN) {
            return;
        }
        if (principal.getRole() == User.Role.CLIENT && workspaceId.equals(principal.getWorkspaceId())) {
            return;
        }
        boolean assigned = assignmentRepository.findByEmployeeId(principal.getId()).stream()
                .anyMatch(a -> a.getWorkspace().getId().equals(workspaceId));
        if (assigned) {
            return;
        }
        throw new AccessDeniedException("Not authorized for this workspace's checklist");
    }

    private UserPrincipal currentPrincipal() {
        return (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }
}
