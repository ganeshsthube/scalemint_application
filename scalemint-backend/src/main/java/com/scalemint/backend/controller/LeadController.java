package com.scalemint.backend.controller;

import com.scalemint.backend.dto.CreateLeadRequest;
import com.scalemint.backend.dto.CreateLeadContactAttemptRequest;
import com.scalemint.backend.dto.CreateLeadFollowUpRequest;
import com.scalemint.backend.dto.UpdateLeadFollowUpRequest;
import com.scalemint.backend.dto.CompleteLeadFollowUpRequest;
import com.scalemint.backend.dto.CollectionPage;
import com.scalemint.backend.dto.LeadAnalyticsResponse;
import com.scalemint.backend.dto.LeadCampaignOption;
import com.scalemint.backend.dto.LeadContactAttemptResponse;
import com.scalemint.backend.dto.LeadFollowUpResponse;
import com.scalemint.backend.dto.LeadImportResponse;
import com.scalemint.backend.dto.LeadCsvPreviewResponse;
import com.scalemint.backend.dto.LeadResponse;
import com.scalemint.backend.dto.UpdateLeadRequest;
import com.scalemint.backend.dto.UpdateLeadStageRequest;
import com.scalemint.backend.entity.Lead;
import com.scalemint.backend.security.UserPrincipal;
import com.scalemint.backend.security.WebhookRateLimiter;
import com.scalemint.backend.service.LeadAnalyticsService;
import com.scalemint.backend.service.LeadService;
import com.scalemint.backend.service.LeadIntakeMappingService;
import com.scalemint.backend.service.LeadFollowUpService;
import com.scalemint.backend.repository.CampaignRepository;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDate;
import java.nio.charset.StandardCharsets;
import java.io.StringWriter;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVPrinter;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
public class LeadController {

    private final LeadService leadService;
    private final LeadAnalyticsService leadAnalyticsService;
    private final LeadFollowUpService leadFollowUpService;
    private final CampaignRepository campaignRepository;
    private final ObjectMapper objectMapper;
    private final LeadIntakeMappingService intakeMappingService;
    private final WebhookRateLimiter rateLimiter;

    public record LeadSourceOption(String value, String label) {}

    public record SaveLeadMappingRequest(@jakarta.validation.constraints.NotNull java.util.Map<String, String> fieldMappings) {}

    @GetMapping("/api/workspaces/{workspaceId}/lead-intake-mappings")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENT', 'CLIENT_TEAM_MEMBER', 'MEDIA_BUYER')")
    public java.util.Map<String, String> getLeadMappings(@PathVariable UUID workspaceId,
                                                         @RequestParam Lead.LeadSource source) {
        leadService.assertCanAccessWorkspace(workspaceId);
        return intakeMappingService.get(workspaceId, source);
    }

    @PutMapping("/api/workspaces/{workspaceId}/lead-intake-mappings")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENT', 'CLIENT_TEAM_MEMBER', 'MEDIA_BUYER')")
    public java.util.Map<String, String> saveLeadMappings(@PathVariable UUID workspaceId,
                                                          @RequestParam Lead.LeadSource source,
                                                          @Valid @RequestBody SaveLeadMappingRequest request) {
        leadService.assertCanAccessWorkspace(workspaceId);
        return intakeMappingService.save(workspaceId, source, request.fieldMappings());
    }

    @GetMapping("/api/lead-sources")
    public List<LeadSourceOption> sources() {
        return Arrays.stream(Lead.LeadSource.values())
                .map(source -> new LeadSourceOption(source.name(), source.getLabel()))
                .toList();
    }

    @GetMapping("/api/workspaces/{workspaceId}/lead-campaigns")
    public List<LeadCampaignOption> leadCampaigns(@PathVariable UUID workspaceId) {
        leadService.assertCanAccessWorkspace(workspaceId);
        return campaignRepository.findByWorkspaceId(workspaceId).stream().map(LeadCampaignOption::new).toList();
    }

    @GetMapping("/api/workspaces/{workspaceId}/leads")
    public CollectionPage<LeadResponse> list(
            @PathVariable UUID workspaceId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "") String search,
            @RequestParam(name = "filter.stage", required = false) Lead.LeadStage stage,
            @RequestParam(name = "filter.source", required = false) Lead.LeadSource source,
            @RequestParam(name = "filter.campaignId", required = false) UUID campaignId,
            @RequestParam(name = "filter.qualityFlag", required = false) Lead.QualityFlag qualityFlag,
            @RequestParam(name = "filter.receivedFrom", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate receivedFrom,
            @RequestParam(name = "filter.receivedTo", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate receivedTo,
            @RequestParam(defaultValue = "createdAt,desc") String sort) {
        return leadService.listForWorkspace(workspaceId, page, size, q == null ? search : q,
                stage, source, campaignId, qualityFlag, receivedFrom, receivedTo, sort);
    }

    @GetMapping(value = "/api/workspaces/{workspaceId}/leads/export", produces = "text/csv")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENT', 'CLIENT_TEAM_MEMBER', 'MEDIA_BUYER')")
    public ResponseEntity<byte[]> exportLeads(
            @PathVariable UUID workspaceId,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "") String search,
            @RequestParam(name = "filter.stage", required = false) Lead.LeadStage stage,
            @RequestParam(name = "filter.source", required = false) Lead.LeadSource source,
            @RequestParam(name = "filter.campaignId", required = false) UUID campaignId,
            @RequestParam(name = "filter.qualityFlag", required = false) Lead.QualityFlag qualityFlag,
            @RequestParam(name = "filter.receivedFrom", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate receivedFrom,
            @RequestParam(name = "filter.receivedTo", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate receivedTo,
            @RequestParam(defaultValue = "createdAt,desc") String sort) {
        UserPrincipal principal = (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        if (!rateLimiter.allow("lead-export:" + principal.getId() + ":" + workspaceId, 5)) {
            throw new org.springframework.web.server.ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Too many exports. Please wait a minute and try again.");
        }
        leadService.assertCanAccessWorkspace(workspaceId);
        StringWriter writer = new StringWriter();
        try (CSVPrinter csv = new CSVPrinter(writer, CSVFormat.DEFAULT.builder().setHeader(
                "Name", "Email", "Phone", "Source", "Campaign", "Stage", "Received at", "Created at",
                "Location", "Service line", "Currently insured", "Purchase timeline", "Next action",
                "Follow-up at", "Labels", "Notes", "Deal value", "Consent", "Source answers", "Attribution").build())) {
            String query = q == null ? search : q;
            int page = 0;
            CollectionPage<LeadResponse> result;
            do {
                result = leadService.listForWorkspace(workspaceId, page, 100, query, stage, source, campaignId,
                        qualityFlag, receivedFrom, receivedTo, sort);
                for (LeadResponse lead : result.items()) {
                    csv.printRecord(
                            safeCsv(lead.getName()), safeCsv(lead.getEmail()), safeCsv(lead.getPhone()),
                            safeCsv(lead.getSourceLabel()), safeCsv(lead.getCampaignName()), safeCsv(lead.getStage()),
                            safeCsv(lead.getSourceSubmittedAt()), safeCsv(lead.getCreatedAt()), safeCsv(lead.getLocation()),
                            safeCsv(lead.getServiceLine()), safeCsv(lead.getCurrentlyInsured()), safeCsv(lead.getPurchaseTimeline()),
                            safeCsv(lead.getNextAction()), safeCsv(lead.getFollowUpAt()), safeCsv(lead.getLabels()),
                            safeCsv(lead.getNotes()), safeCsv(lead.getDealValue()), safeCsv(lead.getConsentText()),
                            safeCsv(objectMapper.writeValueAsString(lead.getCustomFields())),
                            safeCsv(objectMapper.writeValueAsString(lead.getAttribution())));
                }
                page++;
            } while (page < result.totalPages());
        } catch (Exception ex) {
            throw new IllegalStateException("Could not prepare the lead export");
        }
        byte[] body = ("\uFEFF" + writer).getBytes(StandardCharsets.UTF_8);
        return ResponseEntity.ok()
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"scalemint-leads-" + workspaceId + ".csv\"")
                .header(HttpHeaders.CACHE_CONTROL, "no-store, max-age=0")
                .header(HttpHeaders.PRAGMA, "no-cache")
                .body(body);
    }

    private String safeCsv(Object raw) {
        if (raw == null) return "";
        String value = raw.toString();
        String formulaCheck = value.replaceFirst("^[\\u0000-\\u0020]+", "");
        if (!formulaCheck.isEmpty() && "=+-@".indexOf(formulaCheck.charAt(0)) >= 0) return "'" + value;
        return value;
    }

    // Fine-grained access (CLIENT limited to their own workspace, MEDIA_BUYER limited to a
    // workspace they're actually assigned to) is enforced inside LeadAnalyticsService - this
    // just keeps out roles that should never see it at all (e.g. SALES_CLOSER).
    @GetMapping("/api/workspaces/{workspaceId}/lead-analytics")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENT', 'MEDIA_BUYER')")
    public LeadAnalyticsResponse analytics(@PathVariable UUID workspaceId,
                                            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
                                            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
                                            @RequestParam(required = false, defaultValue = "WEEK") LeadAnalyticsService.Granularity granularity) {
        return leadAnalyticsService.getAnalytics(workspaceId, startDate, endDate, granularity);
    }

    @PostMapping("/api/workspaces/{workspaceId}/leads")
    @ResponseStatus(HttpStatus.CREATED)
    public LeadResponse create(@PathVariable UUID workspaceId, @Valid @RequestBody CreateLeadRequest request) {
        return leadService.create(workspaceId, request);
    }

    @PostMapping(value = "/api/workspaces/{workspaceId}/leads/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENT_TEAM_MEMBER', 'MEDIA_BUYER')")
    public LeadImportResponse importCsv(@PathVariable UUID workspaceId,
                                         @RequestParam Lead.LeadSource source,
                                         @RequestParam MultipartFile file,
                                         @RequestParam(required = false) String campaignName,
                                         @RequestParam(required = false) String fieldMappings) {
        java.util.Map<String, String> mappings = java.util.Map.of();
        if (fieldMappings != null && !fieldMappings.isBlank()) {
            try {
                mappings = objectMapper.readValue(fieldMappings, new TypeReference<>() {});
            } catch (Exception ex) {
                throw new IllegalArgumentException("The CSV field mapping is invalid. Preview the file again.");
            }
        }
        return leadService.importCsv(workspaceId, source, file, campaignName, mappings);
    }

    @PostMapping(value = "/api/workspaces/{workspaceId}/leads/import/preview", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENT_TEAM_MEMBER', 'MEDIA_BUYER')")
    public LeadCsvPreviewResponse previewCsv(@PathVariable UUID workspaceId,
                                              @RequestParam Lead.LeadSource source,
                                              @RequestParam MultipartFile file) {
        return leadService.previewCsv(workspaceId, source, file);
    }

    @PatchMapping("/api/leads/{leadId}/stage")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENT', 'CLIENT_TEAM_MEMBER')")
    public LeadResponse updateStage(@PathVariable UUID leadId, @Valid @RequestBody UpdateLeadStageRequest request) {
        return leadService.updateStage(leadId, request.getStage());
    }

    @GetMapping("/api/workspaces/{workspaceId}/leads/{leadId}")
    public LeadResponse get(@PathVariable UUID workspaceId, @PathVariable UUID leadId) {
        return leadService.get(workspaceId, leadId);
    }

    @GetMapping("/api/workspaces/{workspaceId}/lead-owners")
    public java.util.List<LeadService.LeadOwner> owners(@PathVariable UUID workspaceId) {
        return leadService.owners(workspaceId);
    }

    @GetMapping("/api/workspaces/{workspaceId}/leads/{leadId}/stage-history")
    public java.util.List<LeadService.StageChange> history(@PathVariable UUID workspaceId, @PathVariable UUID leadId) {
        return leadService.stageHistory(workspaceId, leadId);
    }

    @GetMapping("/api/workspaces/{workspaceId}/leads/{leadId}/contact-attempts")
    public List<LeadContactAttemptResponse> contactAttempts(@PathVariable UUID workspaceId, @PathVariable UUID leadId) {
        return leadService.contactAttempts(workspaceId, leadId);
    }

    @PostMapping("/api/workspaces/{workspaceId}/leads/{leadId}/contact-attempts")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENT', 'CLIENT_TEAM_MEMBER', 'MEDIA_BUYER')")
    @ResponseStatus(HttpStatus.CREATED)
    public LeadContactAttemptResponse addContactAttempt(@PathVariable UUID workspaceId, @PathVariable UUID leadId,
                                                        @Valid @RequestBody CreateLeadContactAttemptRequest request) {
        return leadService.addContactAttempt(workspaceId, leadId, request);
    }

    @GetMapping("/api/workspaces/{workspaceId}/leads/{leadId}/follow-ups")
    public List<LeadFollowUpResponse> followUps(@PathVariable UUID workspaceId, @PathVariable UUID leadId) {
        return leadFollowUpService.list(workspaceId, leadId);
    }

    @PostMapping("/api/workspaces/{workspaceId}/leads/{leadId}/follow-ups")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENT', 'CLIENT_TEAM_MEMBER', 'MEDIA_BUYER')")
    @ResponseStatus(HttpStatus.CREATED)
    public LeadFollowUpResponse createFollowUp(@PathVariable UUID workspaceId, @PathVariable UUID leadId,
                                               @Valid @RequestBody CreateLeadFollowUpRequest request) {
        return leadFollowUpService.create(workspaceId, leadId, request);
    }

    @PatchMapping("/api/lead-follow-ups/{followUpId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENT', 'CLIENT_TEAM_MEMBER', 'MEDIA_BUYER')")
    public LeadFollowUpResponse updateFollowUp(@PathVariable UUID followUpId,
                                               @Valid @RequestBody UpdateLeadFollowUpRequest request) {
        return leadFollowUpService.update(followUpId, request);
    }

    @PostMapping("/api/lead-follow-ups/{followUpId}/complete")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENT', 'CLIENT_TEAM_MEMBER', 'MEDIA_BUYER')")
    public LeadFollowUpResponse completeFollowUp(@PathVariable UUID followUpId,
                                                  @Valid @RequestBody CompleteLeadFollowUpRequest request) {
        return leadFollowUpService.complete(followUpId, request);
    }

    public record BulkStageRequest(
            @jakarta.validation.constraints.NotEmpty java.util.List<@jakarta.validation.constraints.NotNull UUID> ids,
            @jakarta.validation.constraints.NotNull Lead.LeadStage stage) {}

    @PatchMapping("/api/workspaces/{workspaceId}/leads/bulk-stage")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENT', 'CLIENT_TEAM_MEMBER')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void bulkStage(@PathVariable UUID workspaceId, @Valid @RequestBody BulkStageRequest request) {
        leadService.bulkStage(workspaceId, request.ids(), request.stage());
    }

    @PatchMapping("/api/leads/{leadId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENT', 'CLIENT_TEAM_MEMBER', 'MEDIA_BUYER')")
    public LeadResponse update(@PathVariable UUID leadId, @RequestBody UpdateLeadRequest request) {
        return leadService.update(leadId, request);
    }
}
