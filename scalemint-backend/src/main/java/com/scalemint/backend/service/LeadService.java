package com.scalemint.backend.service;

import com.scalemint.backend.dto.CreateLeadRequest;
import com.scalemint.backend.dto.CollectionPage;
import com.scalemint.backend.dto.LeadImportResponse;
import com.scalemint.backend.dto.LeadCsvPreviewResponse;
import com.scalemint.backend.dto.LeadResponse;
import com.scalemint.backend.dto.CreateLeadContactAttemptRequest;
import com.scalemint.backend.dto.WebhookLeadRequest;
import com.scalemint.backend.entity.BusinessWorkspace;
import com.scalemint.backend.entity.Campaign;
import com.scalemint.backend.entity.Lead;
import com.scalemint.backend.entity.LeadContactAttempt;
import com.scalemint.backend.entity.LeadFollowUp;
import com.scalemint.backend.entity.LeadStageHistory;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.repository.BusinessWorkspaceRepository;
import com.scalemint.backend.repository.LeadRepository;
import com.scalemint.backend.repository.LeadContactAttemptRepository;
import com.scalemint.backend.repository.LeadFollowUpRepository;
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
import java.time.ZoneId;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class LeadService {
    private final LeadIntakeMappingService intakeMappings;

    private final LeadRepository leadRepository;
    private final LeadContactAttemptRepository contactAttemptRepository;
    private final LeadFollowUpRepository followUpRepository;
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
                                                         Lead.QualityFlag qualityFlag, LocalDate receivedFrom,
                                                         LocalDate receivedTo, String sort) {
        assertCanAccessWorkspace(workspaceId);
        String query = search.strip().toLowerCase(Locale.ROOT);
        if (receivedFrom != null && receivedTo != null && receivedFrom.isAfter(receivedTo)) {
            throw new IllegalArgumentException("Received date start must be on or before the end date");
        }
        if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE || query.length() > 254) {
            throw new IllegalArgumentException("Invalid lead paging or search parameters");
        }
        String[] order = sort.split(",", -1);
        if (order.length != 2 || !SORT_FIELDS.contains(order[0])
                || !Set.of("asc", "desc").contains(order[1])) {
            throw new IllegalArgumentException("Invalid lead sort");
        }
        Instant receivedStart = null;
        Instant receivedEndExclusive = null;
        LocalDateTime createdStart = null;
        LocalDateTime createdEndExclusive = null;
        if (receivedFrom != null || receivedTo != null) {
            var workspace = workspaceRepository.findById(workspaceId)
                    .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));
            ZoneId workspaceZone;
            try {
                workspaceZone = workspace.getTimeZone() == null ? ZoneId.systemDefault() : ZoneId.of(workspace.getTimeZone());
            } catch (Exception ignored) {
                workspaceZone = ZoneId.systemDefault();
            }
            if (receivedFrom != null) {
                receivedStart = receivedFrom.atStartOfDay(workspaceZone).toInstant();
                createdStart = receivedStart.atZone(ZoneId.systemDefault()).toLocalDateTime();
            }
            if (receivedTo != null) {
                receivedEndExclusive = receivedTo.plusDays(1).atStartOfDay(workspaceZone).toInstant();
                createdEndExclusive = receivedEndExclusive.atZone(ZoneId.systemDefault()).toLocalDateTime();
            }
        }
        final Instant startInstant = receivedStart;
        final Instant endInstant = receivedEndExclusive;
        final LocalDateTime startLocal = createdStart;
        final LocalDateTime endLocal = createdEndExclusive;
        Specification<Lead> spec = (root, criteria, cb) -> {
            List<Predicate> filters = new ArrayList<>();
            filters.add(cb.equal(root.get("workspace").get("id"), workspaceId));
            if (stage != null) filters.add(cb.equal(root.get("stage"), stage));
            if (source != null) filters.add(cb.equal(root.get("source"), source));
            if (campaignId != null) filters.add(cb.equal(root.get("campaign").get("id"), campaignId));
            if (qualityFlag != null) filters.add(cb.equal(root.get("qualityFlag"), qualityFlag));
            if (startInstant != null || endInstant != null) {
                var submittedAt = root.<Instant>get("sourceSubmittedAt");
                var createdAt = root.<LocalDateTime>get("createdAt");
                List<Predicate> submittedFilters = new ArrayList<>();
                List<Predicate> createdFilters = new ArrayList<>();
                if (startInstant != null) {
                    submittedFilters.add(cb.greaterThanOrEqualTo(submittedAt, startInstant));
                    createdFilters.add(cb.greaterThanOrEqualTo(createdAt, startLocal));
                }
                if (endInstant != null) {
                    submittedFilters.add(cb.lessThan(submittedAt, endInstant));
                    createdFilters.add(cb.lessThan(createdAt, endLocal));
                }
                filters.add(cb.or(
                        cb.and(cb.isNotNull(submittedAt), cb.and(submittedFilters.toArray(Predicate[]::new))),
                        cb.and(cb.isNull(submittedAt), cb.and(createdFilters.toArray(Predicate[]::new)))));
            }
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

    @Transactional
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
                .externalLeadId(blankToNull(request.getExternalLeadId()))
                .sourceSubmittedAt(request.getSourceSubmittedAt())
                .consentText(blankToNull(request.getConsentText()))
                .consentTimestamp(request.getConsentTimestamp() == null ? null
                        : LocalDateTime.ofInstant(request.getConsentTimestamp(), ZoneOffset.UTC))
                .customFields(cleanFields(request.getCustomFields(), 2000))
                .attribution(cleanFields(request.getAttribution(), 500))
                .qualityFlag(scoreLead(workspaceId, request.getPhone(), request.getEmail(),
                        request.getCurrentlyInsured(), request.getPurchaseTimeline()))
                .build();

        Lead saved = leadRepository.save(lead);
        alertClient(saved);
        return new LeadResponse(saved);
    }

    // Entry point for a client's own website form, posting straight through the public webhook -
    // no login involved, see PublicLeadWebhookController. Scores the lead and alerts the client
    // immediately instead of waiting for the hourly digest, since this is already a single event.
    @Transactional
    public LeadResponse createFromWebhook(String workspaceKey, WebhookLeadRequest request) {
        BusinessWorkspace workspace = workspaceRepository.findByWebhookKey(workspaceKey)
                .orElseThrow(() -> new EntityNotFoundException("Invalid webhook key"));

        String submissionId = blankToNull(request.getSubmissionId());
        if (submissionId != null) {
            Lead existing = leadRepository.findByWorkspaceIdAndSourceAndExternalLeadId(
                    workspace.getId(), Lead.LeadSource.WEBSITE, submissionId).orElse(null);
            if (existing != null) return new LeadResponse(existing);
        }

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
                .serviceLine(blankToNull(request.getServiceLine()))
                .location(blankToNull(request.getLocation()))
                .sourceSubmittedAt(request.getSourceSubmittedAt())
                .externalLeadId(submissionId)
                .consentText(blankToNull(request.getConsentText()))
                .consentTimestamp(request.getConsentTimestamp() == null ? null
                        : LocalDateTime.ofInstant(request.getConsentTimestamp(), ZoneOffset.UTC))
                .customFields(cleanFields(request.getCustomFields(), 2000))
                .attribution(cleanFields(request.getAttribution(), 500))
                .qualityFlag(scoreLead(workspace.getId(), request.getPhone(), request.getEmail(),
                        request.getCurrentlyInsured(), request.getPurchaseTimeline()))
                .build();

        Lead saved = leadRepository.save(lead);
        alertClient(saved);
        return new LeadResponse(saved);
    }

    @Transactional
    public boolean importMetaLead(UUID workspaceId, String externalId, String name, String phone,
                               String email, String campaignName, java.time.Instant submittedAt) {
        return importMetaLead(workspaceId, externalId, name, phone, email, campaignName, submittedAt,
                null, null, null, null, null, null, Map.of(), Map.of());
    }

    @Transactional
    public boolean importMetaLead(UUID workspaceId, String externalId, String name, String phone,
                                  String email, String campaignName, Instant submittedAt, String serviceLine,
                                  String location, String currentlyInsured, String purchaseTimeline,
                                  String consentText, Instant consentTimestamp,
                                  Map<String, String> customFields, Map<String, String> attribution) {
        if (leadRepository.existsByWorkspaceIdAndSourceAndExternalLeadId(workspaceId, Lead.LeadSource.META, externalId)) {
            return false;
        }
        BusinessWorkspace workspace = workspaceRepository.findById(workspaceId).orElseThrow();
        Lead saved = leadRepository.saveAndFlush(Lead.builder()
                .workspace(workspace).source(Lead.LeadSource.META).externalLeadId(externalId)
                .name(name).phone(phone).email(email).sourceSubmittedAt(submittedAt)
                .campaignName(campaignName)
                .serviceLine(blankToNull(serviceLine)).location(blankToNull(location))
                .currentlyInsured(blankToNull(currentlyInsured)).purchaseTimeline(blankToNull(purchaseTimeline))
                .consentText(blankToNull(consentText))
                .consentTimestamp(consentTimestamp == null ? null : LocalDateTime.ofInstant(consentTimestamp, ZoneOffset.UTC))
                .customFields(cleanFields(customFields, 2000)).attribution(cleanFields(attribution, 500))
                .campaign(campaignService.resolveOrCreate(workspaceId, campaignName, Lead.LeadSource.META))
                .qualityFlag(scoreLead(workspaceId, phone, email, currentlyInsured, purchaseTimeline)).build());
        alertClient(saved);
        return true;
    }

    private void alertClient(Lead lead) {
        UUID workspaceId = lead.getWorkspace().getId();
        userRepository.findByWorkspaceIdAndRole(workspaceId, User.Role.CLIENT).ifPresent(client ->
                notificationService.notifyAll(List.of(client),
                        lead.getSource() == Lead.LeadSource.META ? "New Meta Instant Form lead"
                                : lead.getSource() == Lead.LeadSource.WEBSITE ? "New website lead" : "New lead received",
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
        userRepository.findByWorkspaceIdAndRoleOrderByCreatedAtAsc(workspaceId, User.Role.CLIENT_TEAM_MEMBER).stream()
                .filter(User::isEnabled).forEach(member -> eligible.put(member.getId(), member));
        User.Role viewerRole = currentPrincipal().getRole();
        if (viewerRole != User.Role.CLIENT && viewerRole != User.Role.CLIENT_TEAM_MEMBER) {
            assignmentRepository.findByWorkspaceId(workspaceId).forEach(assignment -> {
                User employee = assignment.getEmployee();
                if (employee.getRole() == User.Role.MEDIA_BUYER) eligible.put(employee.getId(), employee);
            });
        }
        return eligible.values().stream().map(user -> new LeadOwner(user.getId(), user.getName())).toList();
    }

    @Transactional(readOnly = true)
    public List<StageChange> stageHistory(UUID workspaceId, UUID leadId) {
        get(workspaceId, leadId);
        return leadStageHistoryRepository.findTop50ByLeadIdOrderByTransitionedAtDescIdDesc(leadId).stream()
                .map(change -> new StageChange(change.getFromStage(), change.getToStage(), change.getTransitionedAt()))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<com.scalemint.backend.dto.LeadContactAttemptResponse> contactAttempts(UUID workspaceId, UUID leadId) {
        Lead lead = authorizedLead(workspaceId, leadId);
        return contactAttemptRepository.findTop100ByLeadIdOrderByAttemptedAtDescIdDesc(lead.getId()).stream()
                .map(com.scalemint.backend.dto.LeadContactAttemptResponse::new)
                .toList();
    }

    @Transactional
    public com.scalemint.backend.dto.LeadContactAttemptResponse addContactAttempt(
            UUID workspaceId, UUID leadId, CreateLeadContactAttemptRequest request) {
        Lead lead = authorizedLead(workspaceId, leadId);
        User actor = userRepository.findById(currentPrincipal().getId())
                .orElseThrow(() -> new EntityNotFoundException("Current user not found"));
        String note = blankToNull(request.getNote());
        LeadContactAttempt attempt = contactAttemptRepository.saveAndFlush(LeadContactAttempt.builder()
                .lead(lead)
                .createdBy(actor)
                .method(request.getMethod())
                .outcome(request.getOutcome())
                .note(note)
                .build());
        if (lead.getFirstContactedAt() == null) lead.setFirstContactedAt(LocalDateTime.now());
        return new com.scalemint.backend.dto.LeadContactAttemptResponse(attempt);
    }

    private Lead authorizedLead(UUID workspaceId, UUID leadId) {
        assertCanAccessWorkspace(workspaceId);
        return leadRepository.findById(leadId)
                .filter(lead -> lead.getWorkspace().getId().equals(workspaceId))
                .orElseThrow(() -> new EntityNotFoundException("Lead not found"));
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

    @Transactional(readOnly = true)
    public LeadCsvPreviewResponse previewCsv(UUID workspaceId, Lead.LeadSource source, MultipartFile file) {
        assertCanAccessWorkspace(workspaceId);
        try (CSVParser parser = csvParser(file)) {
            List<String> headers = parser.getHeaderNames();
            if (headers.isEmpty()) throw new IllegalArgumentException("The CSV needs a header row");
            Map<String, String> effective = intakeMappings.resolve(workspaceId, source, headers);
            Set<String> seenPhones = existingPhones(workspaceId);
            Set<String> seenEmails = existingEmails(workspaceId);
            Set<String> seenExternalIds = existingExternalIds(workspaceId, source);
            List<Map<String, String>> samples = new ArrayList<>();
            long rows = 0, duplicates = 0, missingContact = 0;
            for (CSVRecord record : parser) {
                rows++;
                Map<String, String> values = readMappedCsvRow(record, effective);
                String phone = blankToNull(values.get("phone"));
                String email = normalizedEmail(values.get("email"));
                String externalId = blankToNull(values.get("externalLeadId"));
                if ((phone == null || phone.isBlank()) && (email == null || email.isBlank())) missingContact++;
                boolean duplicate = false;
                if (phone != null) duplicate |= !seenPhones.add(phoneKey(phone));
                if (email != null) duplicate |= !seenEmails.add(email);
                if (externalId != null) duplicate |= !seenExternalIds.add(externalId);
                if (duplicate) duplicates++;
                if (samples.size() < 5) {
                    Map<String, String> sample = new LinkedHashMap<>();
                    headers.forEach(header -> sample.put(header, valueFor(record, header)));
                    samples.add(sample);
                }
            }
            Set<String> usedHeaders = new HashSet<>(effective.values());
            List<String> unmapped = headers.stream().filter(h -> !usedHeaders.contains(h)).toList();
            List<LeadCsvPreviewResponse.MappingField> fields = LeadIntakeFieldMapper.FIELDS.stream()
                    .map(field -> new LeadCsvPreviewResponse.MappingField(field.key(), field.label(), field.canonical())).toList();
            return new LeadCsvPreviewResponse(headers, fields, effective, samples, unmapped, rows, duplicates, missingContact);
        } catch (IOException ex) {
            throw new IllegalArgumentException("Could not read this CSV. Save it as UTF-8 CSV and try again.");
        }
    }

    // A preview and the import both use the same canonical field mapping. Unmapped columns are
    // preserved on each lead under customFields rather than discarded.
    @Transactional
    public LeadImportResponse importCsv(UUID workspaceId, Lead.LeadSource source, MultipartFile file,
                                       String campaignOverride, Map<String, String> requestedMappings) {
        assertCanAccessWorkspace(workspaceId);
        String resolvedOverride = blankToNull(campaignOverride);
        BusinessWorkspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));
        try (CSVParser parser = csvParser(file)) {
            List<String> headers = parser.getHeaderNames();
            Map<String, String> mappings = requestedMappings == null || requestedMappings.isEmpty()
                    ? intakeMappings.resolve(workspaceId, source, headers) : new LinkedHashMap<>(requestedMappings);
            validateMappings(headers, mappings);
            Set<String> usedHeaders = new HashSet<>(mappings.values());
            Set<String> existingPhones = existingPhones(workspaceId);
            Set<String> existingEmails = existingEmails(workspaceId);
            Set<String> existingExternalIds = existingExternalIds(workspaceId, source);
            List<Lead> toSave = new ArrayList<>();
            List<String> errors = new ArrayList<>();
            int duplicates = 0, invalid = 0, customFieldsSaved = 0;
            for (CSVRecord record : parser) {
                long rowNumber = record.getRecordNumber() + 1;
                Map<String, String> values = readMappedCsvRow(record, mappings);
                String name = composedName(values);
                String phone = blankToNull(values.get("phone"));
                String email = normalizedEmail(values.get("email"));
                if ((phone == null || phone.isBlank()) && (email == null || email.isBlank())) {
                    invalid++;
                    errors.add("Row " + rowNumber + ": no phone or email mapped; row skipped");
                    continue;
                }
                if (name == null || name.isBlank()) name = phone != null ? "Unknown (" + phone + ")" : email;
                String externalId = blankToNull(values.get("externalLeadId"));
                boolean duplicate = false;
                if (phone != null) duplicate |= !existingPhones.add(phoneKey(phone));
                if (email != null) duplicate |= !existingEmails.add(email);
                if (externalId != null) duplicate |= !existingExternalIds.add(externalId);
                if (duplicate) { duplicates++; continue; }

                String campaignName = resolvedOverride != null ? resolvedOverride : blankToNull(values.get("campaignName"));
                Campaign campaign = campaignService.resolveOrCreate(workspaceId, campaignName, source);
                Map<String, String> customFields = new LinkedHashMap<>();
                Map<String, String> attribution = new LinkedHashMap<>();
                for (String header : headers) {
                    String value = blankToNull(valueFor(record, header));
                    if (value == null || usedHeaders.contains(header)) continue;
                    String key = header.trim().isEmpty() ? "Source field" : header.trim();
                    if (isAttributionField(key)) attribution.put(key, limited(value, 500));
                    else if (customFields.size() < 100) customFields.put(key, limited(value, 2000));
                }
                for (String key : List.of("utmSource", "utmMedium", "utmCampaign", "utmContent", "utmTerm",
                        "sourceCampaignId", "sourceAdSetId", "sourceAdId", "sourceFormId")) {
                    String value = blankToNull(values.get(key));
                    if (value != null) attribution.put(key, limited(value, 500));
                }
                String parsedName = name.trim();
                Lead.LeadBuilder builder = Lead.builder()
                        .workspace(workspace).name(parsedName).phone(phone).email(email).source(source)
                        .externalLeadId(externalId).sourceSubmittedAt(parseSourceInstant(values.get("sourceSubmittedAt")).orElse(null))
                        .campaignName(campaignName).campaign(campaign)
                        .serviceLine(blankToNull(values.get("serviceLine"))).location(blankToNull(values.get("location")))
                        .currentlyInsured(blankToNull(values.get("currentlyInsured")))
                        .purchaseTimeline(blankToNull(values.get("purchaseTimeline")))
                        .consentText(blankToNull(values.get("consentText")))
                        .labels(blankToNull(values.get("labels"))).notes(blankToNull(values.get("notes")))
                        .customFields(customFields).attribution(attribution)
                        .qualityFlag(scoreLead(workspaceId, phone, email,
                                blankToNull(values.get("currentlyInsured")), blankToNull(values.get("purchaseTimeline"))));
                LocalDateTime consentAt = parseSourceInstant(values.get("consentTimestamp")).map(i -> LocalDateTime.ofInstant(i, ZoneOffset.UTC)).orElse(null);
                builder.consentTimestamp(consentAt);
                toSave.add(builder.build());
                if (!customFields.isEmpty() || !attribution.isEmpty()) customFieldsSaved++;
            }
            leadRepository.saveAll(toSave);
            if (!toSave.isEmpty()) alertImportedLeads(workspace, toSave);
            return new LeadImportResponse(toSave.size(), duplicates, invalid, errors, customFieldsSaved);
        } catch (IOException ex) {
            throw new IllegalArgumentException("Could not read this CSV. Save it as UTF-8 CSV and try again.");
        }
    }

    private CSVParser csvParser(MultipartFile file) throws IOException {
        if (file == null || file.isEmpty()) throw new IllegalArgumentException("Choose a non-empty CSV file");
        return CSVParser.parse(new InputStreamReader(file.getInputStream(), StandardCharsets.UTF_8),
                CSVFormat.DEFAULT.builder().setHeader().setSkipHeaderRecord(true).setTrim(true).build());
    }

    private void validateMappings(List<String> headers, Map<String, String> mappings) {
        Set<String> allowed = LeadIntakeFieldMapper.FIELDS.stream().map(LeadIntakeFieldMapper.Field::key).collect(Collectors.toSet());
        if (mappings.keySet().stream().anyMatch(key -> !allowed.contains(key))) throw new IllegalArgumentException("The CSV mapping contains an unsupported ScaleMint field");
        if (mappings.values().stream().anyMatch(header -> !headers.contains(header))) throw new IllegalArgumentException("A selected CSV column no longer exists. Preview the file again.");
    }

    private Map<String, String> readMappedCsvRow(CSVRecord record, Map<String, String> mappings) {
        Map<String, String> values = new LinkedHashMap<>();
        mappings.forEach((field, header) -> values.put(field, valueFor(record, header)));
        return values;
    }

    private String composedName(Map<String, String> values) {
        String name = blankToNull(values.get("name"));
        if (name != null) return name;
        return java.util.stream.Stream.of(values.get("firstName"), values.get("lastName"))
                .map(this::blankToNull).filter(java.util.Objects::nonNull).collect(Collectors.joining(" "));
    }

    private Set<String> existingPhones(UUID workspaceId) {
        return leadRepository.findByWorkspaceId(workspaceId).stream().map(Lead::getPhone).map(this::blankToNull)
                .filter(java.util.Objects::nonNull).map(this::phoneKey).collect(Collectors.toCollection(HashSet::new));
    }

    private Set<String> existingEmails(UUID workspaceId) {
        return leadRepository.findByWorkspaceId(workspaceId).stream().map(Lead::getEmail).map(this::normalizedEmail)
                .filter(java.util.Objects::nonNull).collect(Collectors.toCollection(HashSet::new));
    }

    private Set<String> existingExternalIds(UUID workspaceId, Lead.LeadSource source) {
        return leadRepository.findByWorkspaceIdAndSource(workspaceId, source).stream().map(Lead::getExternalLeadId).map(this::blankToNull)
                .filter(java.util.Objects::nonNull).collect(Collectors.toCollection(HashSet::new));
    }

    private String phoneKey(String phone) { return phone == null ? null : phone.replaceAll("[^0-9]", ""); }
    private String normalizedEmail(String email) { return email == null || email.isBlank() ? null : email.trim().toLowerCase(Locale.ROOT); }
    private boolean isAttributionField(String field) { return LeadIntakeFieldMapper.FIELDS.stream().filter(f -> !f.canonical()).anyMatch(f -> f.key().equals(field)); }
    private String limited(String value, int max) { return value.length() <= max ? value : value.substring(0, max); }

    private Map<String, String> cleanFields(Map<String, String> fields, int valueLimit) {
        if (fields == null || fields.isEmpty()) return Map.of();
        Map<String, String> result = new LinkedHashMap<>();
        fields.forEach((key, value) -> {
            if (key == null || value == null || key.isBlank() || value.isBlank() || result.size() >= 100) return;
            result.put(limited(key.trim(), 120), limited(value.trim(), valueLimit));
        });
        return result;
    }

    private java.util.Optional<Instant> parseSourceInstant(String value) {
        if (value == null || value.isBlank()) return java.util.Optional.empty();
        String candidate = value.trim();
        try { return java.util.Optional.of(Instant.parse(candidate)); } catch (DateTimeParseException ignored) {}
        try { return java.util.Optional.of(OffsetDateTime.parse(candidate.replaceAll("([+-]\\d{2})(\\d{2})$", "$1:$2")).toInstant()); }
        catch (DateTimeParseException ignored) {}
        try { return java.util.Optional.of(LocalDateTime.parse(candidate).toInstant(ZoneOffset.UTC)); }
        catch (DateTimeParseException ignored) {}
        try { return java.util.Optional.of(LocalDate.parse(candidate).atStartOfDay().toInstant(ZoneOffset.UTC)); }
        catch (DateTimeParseException ignored) { return java.util.Optional.empty(); }
    }

    private void alertImportedLeads(BusinessWorkspace workspace, List<Lead> leads) {
        UUID workspaceId = workspace.getId();
        userRepository.findByWorkspaceIdAndRole(workspaceId, User.Role.CLIENT).ifPresent(client ->
                notificationService.notifyAll(List.of(client),
                        leads.size() == 1 ? "New lead imported" : leads.size() + " new leads imported",
                        "/workspaces/" + workspaceId + "/leads"));
        org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(
                new org.springframework.transaction.support.TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        try {
                            leadNotificationService.notifyImmediately(leads);
                        } catch (RuntimeException ex) {
                            log.warn("Could not complete email delivery for {} imported leads", leads.size());
                        }
                    }
                });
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
            if (newStage == Lead.LeadStage.WON || newStage == Lead.LeadStage.LOST) {
                User actor = userRepository.findById(currentPrincipal().getId()).orElse(null);
                java.time.Instant now = java.time.Instant.now();
                List<LeadFollowUp> openFollowUps = followUpRepository.findByLeadIdAndStatus(
                        lead.getId(), LeadFollowUp.Status.OPEN);
                openFollowUps.forEach(followUp -> {
                    followUp.setStatus(LeadFollowUp.Status.CANCELLED);
                    followUp.setCancelledAt(now);
                    followUp.setCancelledBy(actor);
                    followUp.setCancellationReason("Lead marked " + newStage.name().toLowerCase());
                });
                if (!openFollowUps.isEmpty()) followUpRepository.saveAll(openFollowUps);
                lead.setNextAction(null);
                lead.setFollowUpAt(null);
                lead.setFollowUpReminderSentAt(null);
            }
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
            if (lead.getFollowUpAt() != null) {
                lead.setFollowUpAt(null);
                lead.setFollowUpReminderSentAt(null);
            }
        } else if (request.getFollowUpAt() != null && !request.getFollowUpAt().equals(lead.getFollowUpAt())) {
            lead.setFollowUpAt(request.getFollowUpAt());
            lead.setFollowUpReminderSentAt(null);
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
        if (request.isClearDealValue()) {
            lead.setDealValue(null);
        } else if (request.getDealValue() != null) {
            if (request.getDealValue().signum() < 0) throw new IllegalArgumentException("Deal value cannot be negative");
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
        if (principal.getRole() == User.Role.CLIENT_TEAM_MEMBER && workspaceId.equals(principal.getWorkspaceId())) {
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
