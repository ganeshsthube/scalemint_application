package com.scalemint.backend.service;

import com.scalemint.backend.dto.CreateLeadRequest;
import com.scalemint.backend.dto.CollectionPage;
import com.scalemint.backend.dto.LeadImportResponse;
import com.scalemint.backend.dto.LeadResponse;
import com.scalemint.backend.dto.WebhookLeadRequest;
import com.scalemint.backend.entity.BusinessWorkspace;
import com.scalemint.backend.entity.Campaign;
import com.scalemint.backend.entity.Lead;
import com.scalemint.backend.entity.LeadStageHistory;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.repository.BusinessWorkspaceRepository;
import com.scalemint.backend.repository.LeadRepository;
import com.scalemint.backend.repository.LeadStageHistoryRepository;
import com.scalemint.backend.repository.WorkspaceAssignmentRepository;
import com.scalemint.backend.security.UserPrincipal;
import jakarta.persistence.EntityNotFoundException;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class LeadService {

    private final LeadRepository leadRepository;
    private final BusinessWorkspaceRepository workspaceRepository;
    private final WorkspaceAssignmentRepository assignmentRepository;
    private final LeadNotificationService leadNotificationService;
    private final CampaignService campaignService;
    private final LeadStageHistoryRepository leadStageHistoryRepository;
    private final NotificationService notificationService;
    private final com.scalemint.backend.repository.UserRepository userRepository;

    private static final List<String> SEARCH_FIELDS = List.of("name", "email", "phone", "campaignName", "labels");
    private static final Set<String> SORT_FIELDS = Set.of("createdAt", "name", "stage", "source", "dealValue", "qualityFlag");

    @Transactional(readOnly = true)
    public CollectionPage<LeadResponse> listForWorkspace(UUID workspaceId, int page, int size, String search,
                                                         Lead.LeadStage stage, Lead.LeadSource source, UUID campaignId,
                                                         Lead.QualityFlag qualityFlag, String sort) {
        assertCanAccessWorkspace(workspaceId);
        String query = search.strip().toLowerCase(Locale.ROOT);
        if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE || query.length() > 254) {
            throw new IllegalArgumentException("Invalid lead paging or search parameters");
        }
        String[] order = sort.split(",", -1);
        if (order.length != 2 || !SORT_FIELDS.contains(order[0])
                || !Set.of("asc", "desc").contains(order[1])) {
            throw new IllegalArgumentException("Invalid lead sort");
        }
        Specification<Lead> spec = (root, criteria, cb) -> {
            List<Predicate> filters = new ArrayList<>();
            filters.add(cb.equal(root.get("workspace").get("id"), workspaceId));
            if (stage != null) filters.add(cb.equal(root.get("stage"), stage));
            if (source != null) filters.add(cb.equal(root.get("source"), source));
            if (campaignId != null) filters.add(cb.equal(root.get("campaign").get("id"), campaignId));
            if (qualityFlag != null) filters.add(cb.equal(root.get("qualityFlag"), qualityFlag));
            if (!query.isEmpty()) {
                filters.add(cb.or(SEARCH_FIELDS.stream()
                        .map(field -> cb.gt(cb.locate(cb.lower(root.<String>get(field)), query), 0))
                        .toArray(Predicate[]::new)));
            }
            return cb.and(filters.toArray(Predicate[]::new));
        };
        Sort ordering = Sort.by(Sort.Direction.fromString(order[1]), order[0]).and(Sort.by("id"));
        var result = leadRepository.findAll(spec, PageRequest.of(page, size, ordering)).map(LeadResponse::new);
        return new CollectionPage<>(result.getContent(), page, size, result.getTotalElements(), result.getTotalPages());
    }

    public LeadResponse create(UUID workspaceId, CreateLeadRequest request) {
        assertCanAccessWorkspace(workspaceId);
        BusinessWorkspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));

        Campaign campaign = campaignService.resolveOrCreate(workspaceId, request.getCampaignName(), request.getSource());

        Lead lead = Lead.builder()
                .workspace(workspace)
                .name(request.getName())
                .phone(request.getPhone())
                .email(request.getEmail())
                .source(request.getSource())
                .campaignName(request.getCampaignName())
                .campaign(campaign)
                .serviceLine(request.getServiceLine())
                .location(request.getLocation())
                .notes(request.getNotes())
                .currentlyInsured(request.getCurrentlyInsured())
                .purchaseTimeline(request.getPurchaseTimeline())
                .qualityFlag(scoreLead(workspaceId, request.getPhone(), request.getEmail(),
                        request.getCurrentlyInsured(), request.getPurchaseTimeline()))
                .build();

        Lead saved = leadRepository.save(lead);
        return new LeadResponse(saved);
    }

    // Entry point for a client's own website form, posting straight through the public webhook -
    // no login involved, see PublicLeadWebhookController. Scores the lead and alerts the client
    // immediately instead of waiting for the hourly digest, since this is already a single event.
    @Transactional
    public LeadResponse createFromWebhook(String workspaceKey, WebhookLeadRequest request) {
        BusinessWorkspace workspace = workspaceRepository.findByWebhookKey(workspaceKey)
                .orElseThrow(() -> new EntityNotFoundException("Invalid webhook key"));

        Campaign campaign = campaignService.resolveOrCreate(workspace.getId(), request.getCampaignName(), Lead.LeadSource.WEBSITE);

        Lead lead = Lead.builder()
                .workspace(workspace)
                .name(request.getName())
                .phone(request.getPhone())
                .email(request.getEmail())
                .source(Lead.LeadSource.WEBSITE)
                .campaignName(request.getCampaignName())
                .campaign(campaign)
                .currentlyInsured(request.getCurrentlyInsured())
                .purchaseTimeline(request.getPurchaseTimeline())
                .qualityFlag(scoreLead(workspace.getId(), request.getPhone(), request.getEmail(),
                        request.getCurrentlyInsured(), request.getPurchaseTimeline()))
                .build();

        Lead saved = leadRepository.save(lead);
        alertClient(saved);
        return new LeadResponse(saved);
    }

    @Transactional
    public void importMetaLead(UUID workspaceId, String externalId, String name, String phone,
                               String email, String campaignName, java.time.Instant submittedAt) {
        if (leadRepository.existsByWorkspaceIdAndSourceAndExternalLeadId(workspaceId, Lead.LeadSource.META, externalId)) {
            return;
        }
        BusinessWorkspace workspace = workspaceRepository.findById(workspaceId).orElseThrow();
        Lead saved = leadRepository.saveAndFlush(Lead.builder()
                .workspace(workspace).source(Lead.LeadSource.META).externalLeadId(externalId)
                .name(name).phone(phone).email(email).sourceSubmittedAt(submittedAt)
                .campaignName(campaignName)
                .campaign(campaignService.resolveOrCreate(workspaceId, campaignName, Lead.LeadSource.META))
                .qualityFlag(scoreLead(workspaceId, phone, email, null, null)).build());
        alertClient(saved);
    }

    private void alertClient(Lead lead) {
        UUID workspaceId = lead.getWorkspace().getId();
        userRepository.findByWorkspaceIdAndRole(workspaceId, User.Role.CLIENT).ifPresent(client ->
                notificationService.notifyAll(List.of(client),
                        lead.getSource() == Lead.LeadSource.META ? "New Meta Instant Form lead" : "New website lead",
                        "/workspaces/" + workspaceId + "/leads?lead=" + lead.getId()));
        org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(
                new org.springframework.transaction.support.TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        try {
                            leadNotificationService.notifyAfterIntake(lead.getId());
                        } catch (RuntimeException ex) {
                            log.warn("Could not complete email delivery for lead {}", lead.getId());
                        }
                    }
                });
    }

    @Transactional(readOnly = true)
    public LeadResponse get(UUID workspaceId, UUID leadId) {
        assertCanAccessWorkspace(workspaceId);
        return leadRepository.findById(leadId)
                .filter(lead -> lead.getWorkspace().getId().equals(workspaceId))
                .map(LeadResponse::new).orElseThrow(() -> new EntityNotFoundException("Lead not found"));
    }

    public record StageChange(Lead.LeadStage from, Lead.LeadStage to, LocalDateTime at) {}

    public record LeadOwner(UUID id, String name) {}

    @Transactional(readOnly = true)
    public List<LeadOwner> owners(UUID workspaceId) {
        assertCanAccessWorkspace(workspaceId);
        Map<UUID, User> eligible = new java.util.LinkedHashMap<>();
        userRepository.findByWorkspaceIdAndRole(workspaceId, User.Role.CLIENT)
                .ifPresent(client -> eligible.put(client.getId(), client));
        assignmentRepository.findByWorkspaceId(workspaceId).forEach(assignment -> {
            User employee = assignment.getEmployee();
            if (employee.getRole() == User.Role.MEDIA_BUYER) eligible.put(employee.getId(), employee);
        });
        return eligible.values().stream().map(user -> new LeadOwner(user.getId(), user.getName())).toList();
    }

    @Transactional(readOnly = true)
    public List<StageChange> stageHistory(UUID workspaceId, UUID leadId) {
        get(workspaceId, leadId);
        return leadStageHistoryRepository.findTop50ByLeadIdOrderByTransitionedAtDescIdDesc(leadId).stream()
                .map(change -> new StageChange(change.getFromStage(), change.getToStage(), change.getTransitionedAt()))
                .toList();
    }

    @Transactional
    public void bulkStage(UUID workspaceId, List<UUID> ids, Lead.LeadStage stage) {
        assertCanAccessWorkspace(workspaceId);
        if (ids.isEmpty() || ids.size() > 100 || stage == null) {
            throw new IllegalArgumentException("Select between 1 and 100 leads and a stage");
        }
        for (UUID id : new java.util.LinkedHashSet<>(ids)) {
            get(workspaceId, id);
            updateStage(id, stage);
        }
    }

    // Automated triage at intake time: duplicate and phone-format checks catch junk, the two
    // qualifying answers (when present) give a simple HIGH/LOW signal - no human review needed
    // before the client sees the lead, just a priority hint.
    private Lead.QualityFlag scoreLead(UUID workspaceId, String phone, String email,
                                        String currentlyInsured, String purchaseTimeline) {
        boolean duplicate = (phone != null && !phone.isBlank() && leadRepository.existsByWorkspaceIdAndPhone(workspaceId, phone.trim()))
                || (email != null && !email.isBlank() && leadRepository.existsByWorkspaceIdAndEmail(workspaceId, email.trim()));
        if (duplicate) {
            return Lead.QualityFlag.DUPLICATE;
        }
        if (phone != null && !phone.isBlank() && !isValidPhone(phone)) {
            return Lead.QualityFlag.INVALID_PHONE;
        }
        if (currentlyInsured != null && purchaseTimeline != null) {
            boolean notInsured = "no".equalsIgnoreCase(currentlyInsured.trim());
            boolean urgent = "this week".equalsIgnoreCase(purchaseTimeline.trim())
                    || "this month".equalsIgnoreCase(purchaseTimeline.trim());
            if (notInsured && urgent) {
                return Lead.QualityFlag.HIGH;
            }
        }
        if (purchaseTimeline != null && "just browsing".equalsIgnoreCase(purchaseTimeline.trim())) {
            return Lead.QualityFlag.LOW;
        }
        return Lead.QualityFlag.NEEDS_REVIEW;
    }

    private boolean isValidPhone(String phone) {
        String digits = phone.replaceAll("[^0-9]", "");
        return digits.length() >= 7 && digits.length() <= 15;
    }

    private static final Map<String, Set<String>> COLUMN_ALIASES = Map.of(
            "name", Set.of("name", "fullname", "contactname", "leadname", "firstname"),
            "email", Set.of("email", "emailaddress"),
            "phone", Set.of("phone", "phonenumber", "mobile", "mobilenumber", "contactnumber"),
            "campaignName", Set.of("campaign", "campaignname", "adname", "formname"),
            "location", Set.of("location", "city", "zip", "zipcode", "postcode")
    );

    // Parses a CSV exported from Meta/Google Ads Lead Center (or any similarly-shaped export) and
    // bulk-creates leads. Column headers are matched loosely (case/spacing-insensitive against known
    // aliases) since Meta's own export headers vary by form and aren't something we control.
    public LeadImportResponse importCsv(UUID workspaceId, Lead.LeadSource source, MultipartFile file, String campaignOverride) {
        assertCanAccessWorkspace(workspaceId);
        String resolvedOverride = blankToNull(campaignOverride);
        BusinessWorkspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));

        List<Lead> existing = leadRepository.findByWorkspaceId(workspaceId);
        Set<String> existingPhones = existing.stream()
                .map(Lead::getPhone)
                .filter(p -> p != null && !p.isBlank())
                .map(String::trim)
                .collect(Collectors.toCollection(HashSet::new));
        Set<String> existingEmails = existing.stream()
                .map(Lead::getEmail)
                .filter(e -> e != null && !e.isBlank())
                .map(email -> email.trim().toLowerCase())
                .collect(Collectors.toCollection(HashSet::new));

        int imported = 0;
        int duplicates = 0;
        int invalid = 0;
        List<String> errors = new ArrayList<>();

        try (CSVParser parser = CSVParser.parse(
                new InputStreamReader(file.getInputStream(), StandardCharsets.UTF_8),
                CSVFormat.DEFAULT.builder().setHeader().setSkipHeaderRecord(true).setTrim(true).build())) {

            Map<String, String> columnByField = mapColumns(parser.getHeaderNames());
            List<Lead> toSave = new ArrayList<>();

            for (CSVRecord record : parser) {
                long rowNumber = record.getRecordNumber() + 1;
                String name = valueFor(record, columnByField.get("name"));
                String phone = valueFor(record, columnByField.get("phone"));

                // A name-less row is still worth keeping if there's a phone to call - staff can fill
                // in the real name once they reach the lead. Only truly unusable rows (no name AND no
                // phone, nothing to identify or contact them by) get skipped as invalid.
                if ((name == null || name.isBlank()) && (phone == null || phone.isBlank())) {
                    invalid++;
                    errors.add("Row " + rowNumber + ": missing both name and phone, skipped");
                    continue;
                }
                if (name == null || name.isBlank()) {
                    name = "Unknown (" + phone.trim() + ")";
                }

                String email = valueFor(record, columnByField.get("email"));
                boolean isDuplicate = (phone != null && !phone.isBlank() && existingPhones.contains(phone.trim()))
                        || (email != null && !email.isBlank() && existingEmails.contains(email.trim().toLowerCase()));
                if (isDuplicate) {
                    duplicates++;
                    continue;
                }

                String campaignName = resolvedOverride != null
                        ? resolvedOverride
                        : blankToNull(valueFor(record, columnByField.get("campaignName")));
                Campaign campaign = campaignService.resolveOrCreate(workspaceId, campaignName, source);

                toSave.add(Lead.builder()
                        .workspace(workspace)
                        .name(name.trim())
                        .phone(blankToNull(phone))
                        .email(blankToNull(email))
                        .source(source)
                        .campaignName(campaignName)
                        .campaign(campaign)
                        .location(blankToNull(valueFor(record, columnByField.get("location"))))
                        .build());

                if (phone != null && !phone.isBlank()) {
                    existingPhones.add(phone.trim());
                }
                if (email != null && !email.isBlank()) {
                    existingEmails.add(email.trim().toLowerCase());
                }
            }

            leadRepository.saveAll(toSave);
            imported = toSave.size();
        } catch (IOException e) {
            throw new IllegalArgumentException("Failed to read CSV file: " + e.getMessage());
        }

        return new LeadImportResponse(imported, duplicates, invalid, errors);
    }

    private Map<String, String> mapColumns(List<String> headers) {
        Map<String, String> result = new HashMap<>();
        for (String header : headers) {
            String normalized = header.toLowerCase().replaceAll("[^a-z0-9]", "");
            for (Map.Entry<String, Set<String>> entry : COLUMN_ALIASES.entrySet()) {
                if (!result.containsKey(entry.getKey()) && entry.getValue().contains(normalized)) {
                    result.put(entry.getKey(), header);
                }
            }
        }
        return result;
    }

    private String valueFor(CSVRecord record, String column) {
        if (column == null || !record.isMapped(column)) {
            return null;
        }
        return record.get(column);
    }

    private String blankToNull(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }

    @Transactional
    public LeadResponse updateStage(UUID leadId, Lead.LeadStage newStage) {
        Lead lead = leadRepository.findById(leadId)
                .orElseThrow(() -> new EntityNotFoundException("Lead not found: " + leadId));
        assertCanAccessWorkspace(lead.getWorkspace().getId());
        // Captured once, the first time a lead ever leaves NEW - this is what speed-to-lead
        // analytics measures against, not createdAt vs. "now" at report time.
        if (lead.getFirstContactedAt() == null && newStage != Lead.LeadStage.NEW) {
            lead.setFirstContactedAt(LocalDateTime.now());
        }
        Lead.LeadStage previousStage = lead.getStage();
        if (previousStage != newStage) {
            leadStageHistoryRepository.save(LeadStageHistory.builder()
                    .lead(lead)
                    .fromStage(previousStage)
                    .toStage(newStage)
                    .transitionedAt(LocalDateTime.now())
                    .build());
        }
        lead.setStage(newStage);
        Lead saved = leadRepository.save(lead);
        return new LeadResponse(saved);
    }

    @Transactional
    public LeadResponse update(UUID leadId, com.scalemint.backend.dto.UpdateLeadRequest request) {
        Lead lead = leadRepository.findById(leadId)
                .orElseThrow(() -> new EntityNotFoundException("Lead not found: " + leadId));
        assertCanAccessWorkspace(lead.getWorkspace().getId());
        if (request.getName() != null && !request.getName().isBlank()) {
            lead.setName(request.getName().trim());
        }
        if (request.getPhone() != null) {
            lead.setPhone(blankToNull(request.getPhone()));
        }
        if (request.getEmail() != null) {
            lead.setEmail(blankToNull(request.getEmail()));
        }
        if (request.getNotes() != null) {
            if (request.getNotes().length() > 4000) throw new IllegalArgumentException("Notes must be 4000 characters or fewer");
            lead.setNotes(blankToNull(request.getNotes()));
        }
        if (request.getNextAction() != null) {
            if (request.getNextAction().length() > 200) throw new IllegalArgumentException("Next action must be 200 characters or fewer");
            lead.setNextAction(blankToNull(request.getNextAction()));
        }
        if (request.isClearFollowUpAt()) {
            lead.setFollowUpAt(null);
        } else if (request.getFollowUpAt() != null) {
            lead.setFollowUpAt(request.getFollowUpAt());
        }
        if (request.getLabels() != null) {
            if (request.getLabels().length() > 255) throw new IllegalArgumentException("Labels must be 255 characters or fewer");
            lead.setLabels(blankToNull(request.getLabels()));
        }
        if (request.isClearOwner()) {
            lead.setOwnerId(null);
        } else if (request.getOwnerId() != null) {
            boolean eligible = owners(lead.getWorkspace().getId()).stream()
                    .anyMatch(owner -> owner.id().equals(request.getOwnerId()));
            if (!eligible) throw new IllegalArgumentException("Select an owner from this workspace");
            lead.setOwnerId(request.getOwnerId());
        }
        if (request.getCampaignName() != null) {
            Campaign campaign = campaignService.resolveOrCreate(
                    lead.getWorkspace().getId(), request.getCampaignName(), lead.getSource());
            lead.setCampaignName(blankToNull(request.getCampaignName()));
            lead.setCampaign(campaign);
        }
        if (request.getDealValue() != null) {
            lead.setDealValue(request.getDealValue());
        }
        if (request.getLostReason() != null) {
            lead.setLostReason(request.getLostReason());
        }
        Lead saved = leadRepository.save(lead);
        return new LeadResponse(saved);
    }

    public void assertCanAccessWorkspace(UUID workspaceId) {
        UserPrincipal principal = currentPrincipal();
        if (principal.getRole() == User.Role.ADMIN) {
            return;
        }
        if (principal.getRole() == User.Role.CLIENT && workspaceId.equals(principal.getWorkspaceId())) {
            return;
        }
        // Sales closers work the deal through to close, not the lead pipeline itself - no lead access
        // regardless of assignment.
        if (principal.getRole() == User.Role.SALES_CLOSER) {
            throw new AccessDeniedException("Sales closers don't have access to leads");
        }
        boolean assigned = assignmentRepository.findByEmployeeId(principal.getId()).stream()
                .anyMatch(a -> a.getWorkspace().getId().equals(workspaceId));
        if (assigned) {
            return;
        }
        throw new AccessDeniedException("Not authorized for this workspace's leads");
    }

    private UserPrincipal currentPrincipal() {
        return (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }
}
