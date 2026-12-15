package com.scalemint.backend.controller;

import com.scalemint.backend.dto.AddCampaignSpendRequest;
import com.scalemint.backend.dto.CampaignResponse;
import com.scalemint.backend.dto.CampaignSpendResponse;
import com.scalemint.backend.dto.CreateCampaignRequest;
import com.scalemint.backend.service.CampaignService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

// Spend is financial/budget data - admin only, same as Client Payments and Payouts elsewhere.
@RestController
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class CampaignController {

    private final CampaignService campaignService;

    @GetMapping("/api/workspaces/{workspaceId}/campaigns")
    public List<CampaignResponse> list(@PathVariable UUID workspaceId) {
        return campaignService.listForWorkspace(workspaceId);
    }

    @PostMapping("/api/workspaces/{workspaceId}/campaigns")
    @ResponseStatus(HttpStatus.CREATED)
    public CampaignResponse create(@PathVariable UUID workspaceId, @Valid @RequestBody CreateCampaignRequest request) {
        return campaignService.create(workspaceId, request);
    }

    @PostMapping("/api/campaigns/{campaignId}/spend")
    @ResponseStatus(HttpStatus.CREATED)
    public CampaignSpendResponse addSpend(@PathVariable UUID campaignId, @Valid @RequestBody AddCampaignSpendRequest request) {
        return campaignService.addSpend(campaignId, request);
    }

    @GetMapping("/api/campaigns/{campaignId}/spend")
    public List<CampaignSpendResponse> spendHistory(@PathVariable UUID campaignId) {
        return campaignService.getSpendHistory(campaignId);
    }
}
