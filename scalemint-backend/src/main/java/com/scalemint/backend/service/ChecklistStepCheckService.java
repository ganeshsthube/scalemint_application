package com.scalemint.backend.service;

import com.scalemint.backend.dto.ChecklistStepCheckResponse;
import com.scalemint.backend.entity.ChecklistItem;
import com.scalemint.backend.entity.ChecklistStepCheck;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.repository.ChecklistItemRepository;
import com.scalemint.backend.repository.ChecklistStepCheckRepository;
import com.scalemint.backend.repository.UserRepository;
import com.scalemint.backend.repository.WorkspaceAssignmentRepository;
import com.scalemint.backend.security.UserPrincipal;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ChecklistStepCheckService {

    private record Definition(String key, String label, String guidance) {}

    private static final String PRE_LAUNCH = "Pre-launch checks complete";
    private static final String FOLLOW_UP = "Lead follow-up plan confirmed";

    private static final Map<String, List<Definition>> DEFINITIONS = Map.of(
            PRE_LAUNCH, List.of(
                    new Definition("meta_assets", "Correct Meta assets selected", "Confirm the client’s Facebook Page and Instagram account, if used, are the intended business assets."),
                    new Definition("partner_access", "Partner and ad account access verified", "Confirm ScaleMint has the required partner access in the correct Meta Business Portfolio and ad account."),
                    new Definition("billing_budget", "Billing and trial budget confirmed", "Verify the client’s payment method and the agreed US$20–$50 daily trial budget."),
                    new Definition("campaign_review", "Campaign setup reviewed", "Check the campaign objective, service area, audience, creative, and schedule with the client."),
                    new Definition("destination", "Lead destination tested", "Open the approved website form or Meta instant form and verify it works on mobile."),
                    new Definition("privacy_disclosure", "Privacy and insurance disclosures checked", "Confirm the privacy notice, consent language, and applicable insurance disclosures are present."),
                    new Definition("test_lead", "Test lead received in ScaleMint", "Submit a test through the chosen source. Confirm contact fields and source/campaign attribution are correct; verify the Sheet path too when used."),
                    new Definition("client_alert", "Client lead alert verified", "Confirm the client receives the new-lead alert and can open the lead in their workspace.")),
            FOLLOW_UP, List.of(
                    new Definition("lead_owner", "Client lead handler identified", "Confirm the client-side person responsible for new inquiries is known and assigned as lead owner where available."),
                    new Definition("response_time", "First-response target agreed", "Confirm the client knows how quickly new leads should receive their first response, including business-hours expectations."),
                    new Definition("channels", "Contact channels agreed", "Confirm which available channels the client will use: phone call, SMS/text, and/or email."),
                    new Definition("cadence", "Follow-up cadence agreed", "Agree when the client will retry if a lead does not answer, and when the lead should be considered unresponsive."),
                    new Definition("outcomes", "Lead stages and contact outcomes explained", "Confirm the client knows how to update lead stages and log each call, text, or email attempt in ScaleMint."),
                    new Definition("appointments", "Appointment handoff agreed", "Confirm how booked appointments are scheduled and recorded, and who owns the next action."),
                    new Definition("exceptions", "Opt-outs and invalid leads covered", "Confirm how the client records wrong numbers, duplicates, opt-outs, and other leads that should not be contacted."))
    );

    private final ChecklistItemRepository checklistItemRepository;
    private final ChecklistStepCheckRepository checkRepository;
    private final WorkspaceAssignmentRepository assignmentRepository;
    private final UserRepository userRepository;
    private final ChecklistItemService checklistItemService;

    public static int requiredCheckCount(String itemName) {
        return DEFINITIONS.getOrDefault(itemName, List.of()).size();
    }

    @Transactional(readOnly = true)
    public List<ChecklistStepCheckResponse> getChecks(UUID itemId) {
        ChecklistItem item = requireStep(itemId);
        assertCanManage(item);
        Map<String, ChecklistStepCheck> saved = checkRepository.findByChecklistItemId(itemId).stream()
                .collect(Collectors.toMap(ChecklistStepCheck::getCheckKey, Function.identity()));
        return definitionsFor(item).stream()
                .map(definition -> new ChecklistStepCheckResponse(definition.key(), definition.label(), definition.guidance(), saved.get(definition.key())))
                .toList();
    }

    @Transactional
    public List<ChecklistStepCheckResponse> updateCheck(UUID itemId, String checkKey, boolean checked) {
        ChecklistItem item = requireStep(itemId);
        UserPrincipal principal = assertCanManage(item);
        Definition definition = definitionsFor(item).stream()
                .filter(candidate -> candidate.key().equals(checkKey))
                .findFirst().orElseThrow(() -> new IllegalArgumentException("Unknown check for this checklist step"));

        ChecklistStepCheck record = checkRepository.findByChecklistItemIdAndCheckKey(itemId, checkKey)
                .orElseGet(() -> ChecklistStepCheck.builder().checklistItem(item).checkKey(checkKey).build());
        record.setChecked(checked);
        record.setUpdatedAt(LocalDateTime.now());
        userRepository.findById(principal.getId()).ifPresent(record::setUpdatedBy);
        checkRepository.save(record);

        boolean complete = definitionsFor(item).stream().allMatch(check ->
                checkRepository.findByChecklistItemIdAndCheckKey(itemId, check.key())
                        .map(ChecklistStepCheck::isChecked).orElse(false));
        if (complete && item.getStatus() != ChecklistItem.ItemStatus.DONE) {
            checklistItemService.updateStatus(itemId, ChecklistItem.ItemStatus.DONE);
        } else if (!complete && item.getStatus() == ChecklistItem.ItemStatus.DONE) {
            checklistItemService.updateStatus(itemId, ChecklistItem.ItemStatus.PENDING);
        }
        return getChecks(itemId);
    }

    private ChecklistItem requireStep(UUID itemId) {
        return checklistItemRepository.findById(itemId)
                .orElseThrow(() -> new EntityNotFoundException("Checklist item not found: " + itemId));
    }

    private List<Definition> definitionsFor(ChecklistItem item) {
        List<Definition> definitions = DEFINITIONS.get(item.getItemName());
        if (definitions == null) throw new IllegalArgumentException("This checklist step does not have a detailed check list");
        return definitions;
    }

    private UserPrincipal assertCanManage(ChecklistItem item) {
        UserPrincipal principal = (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        User.Role role = principal.getRole();
        boolean specialClientConfirmation = FOLLOW_UP.equals(item.getItemName())
                && role == User.Role.CLIENT && item.getWorkspace().getId().equals(principal.getWorkspaceId());
        boolean assignedMediaBuyer = role == User.Role.MEDIA_BUYER && assignmentRepository.findByEmployeeId(principal.getId()).stream()
                .anyMatch(assignment -> assignment.getWorkspace().getId().equals(item.getWorkspace().getId()));
        if (role != User.Role.ADMIN && !assignedMediaBuyer && !specialClientConfirmation) {
            throw new AccessDeniedException("Only the assigned ScaleMint media buyer or an admin can update these checks");
        }
        return principal;
    }
}
