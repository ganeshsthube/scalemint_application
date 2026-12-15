package com.scalemint.backend.controller;

import com.scalemint.backend.dto.CreateLeadRequest;
import com.scalemint.backend.dto.CollectionPage;
import com.scalemint.backend.dto.LeadAnalyticsResponse;
import com.scalemint.backend.dto.LeadImportResponse;
import com.scalemint.backend.dto.LeadResponse;
import com.scalemint.backend.dto.UpdateLeadRequest;
import com.scalemint.backend.dto.UpdateLeadStageRequest;
import com.scalemint.backend.entity.Lead;
import com.scalemint.backend.service.LeadAnalyticsService;
import com.scalemint.backend.service.LeadService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDate;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
public class LeadController {

    private final LeadService leadService;
    private final LeadAnalyticsService leadAnalyticsService;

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
            @RequestParam(defaultValue = "createdAt,desc") String sort) {
        return leadService.listForWorkspace(workspaceId, page, size, q == null ? search : q,
                stage, source, campaignId, qualityFlag, sort);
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
    @PreAuthorize("hasAnyRole('ADMIN', 'MEDIA_BUYER')")
    public LeadImportResponse importCsv(@PathVariable UUID workspaceId,
                                         @RequestParam Lead.LeadSource source,
                                         @RequestParam MultipartFile file,
                                         @RequestParam(required = false) String campaignName) {
        return leadService.importCsv(workspaceId, source, file, campaignName);
    }

    @PatchMapping("/api/leads/{leadId}/stage")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENT')")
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

    public record BulkStageRequest(
            @jakarta.validation.constraints.NotEmpty java.util.List<@jakarta.validation.constraints.NotNull UUID> ids,
            @jakarta.validation.constraints.NotNull Lead.LeadStage stage) {}

    @PatchMapping("/api/workspaces/{workspaceId}/leads/bulk-stage")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENT')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void bulkStage(@PathVariable UUID workspaceId, @Valid @RequestBody BulkStageRequest request) {
        leadService.bulkStage(workspaceId, request.ids(), request.stage());
    }

    @PatchMapping("/api/leads/{leadId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'CLIENT', 'MEDIA_BUYER')")
    public LeadResponse update(@PathVariable UUID leadId, @RequestBody UpdateLeadRequest request) {
        return leadService.update(leadId, request);
    }
}
