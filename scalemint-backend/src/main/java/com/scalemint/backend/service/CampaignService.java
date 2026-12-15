package com.scalemint.backend.service;

import com.scalemint.backend.dto.AddCampaignSpendRequest;
import com.scalemint.backend.dto.CampaignResponse;
import com.scalemint.backend.dto.CampaignSpendResponse;
import com.scalemint.backend.dto.CreateCampaignRequest;
import com.scalemint.backend.entity.BusinessWorkspace;
import com.scalemint.backend.entity.Campaign;
import com.scalemint.backend.entity.CampaignSpend;
import com.scalemint.backend.entity.Lead;
import com.scalemint.backend.repository.BusinessWorkspaceRepository;
import com.scalemint.backend.repository.CampaignRepository;
import com.scalemint.backend.repository.CampaignSpendRepository;
import com.scalemint.backend.repository.LeadRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

// Campaigns are the thing ad spend attaches to - resolved/auto-created by name as leads come in
// (from CSV imports or the website webhook), or created upfront by an admin who wants to log
// spend before any leads have landed yet.
@Service
@RequiredArgsConstructor
public class CampaignService {

    private final CampaignRepository campaignRepository;
    private final CampaignSpendRepository campaignSpendRepository;
    private final BusinessWorkspaceRepository workspaceRepository;
    private final LeadRepository leadRepository;

    public Campaign resolveOrCreate(UUID workspaceId, String name, Lead.LeadSource source) {
        String resolvedName = (name == null || name.isBlank())
                ? defaultNameFor(source)
                : name.trim();

        return campaignRepository.findByWorkspaceIdAndNameIgnoreCase(workspaceId, resolvedName)
                .orElseGet(() -> {
                    BusinessWorkspace workspace = workspaceRepository.findById(workspaceId)
                            .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));
                    return campaignRepository.save(Campaign.builder()
                            .workspace(workspace)
                            .name(resolvedName)
                            .source(source)
                            .build());
                });
    }

    private String defaultNameFor(Lead.LeadSource source) {
        return source == Lead.LeadSource.WEBSITE ? "Website - General" : source.name() + " - Uncategorized";
    }

    public CampaignResponse create(UUID workspaceId, CreateCampaignRequest request) {
        BusinessWorkspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));
        if (campaignRepository.findByWorkspaceIdAndNameIgnoreCase(workspaceId, request.getName().trim()).isPresent()) {
            throw new IllegalArgumentException("A campaign with this name already exists");
        }
        Campaign saved = campaignRepository.save(Campaign.builder()
                .workspace(workspace)
                .name(request.getName().trim())
                .source(request.getSource())
                .build());
        return toResponse(saved);
    }

    public List<CampaignResponse> listForWorkspace(UUID workspaceId) {
        return campaignRepository.findByWorkspaceId(workspaceId).stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    public CampaignSpendResponse addSpend(UUID campaignId, AddCampaignSpendRequest request) {
        Campaign campaign = campaignRepository.findById(campaignId)
                .orElseThrow(() -> new EntityNotFoundException("Campaign not found: " + campaignId));
        CampaignSpend saved = campaignSpendRepository.save(CampaignSpend.builder()
                .campaign(campaign)
                .amount(request.getAmount())
                .periodLabel(request.getPeriodLabel())
                .build());
        return new CampaignSpendResponse(saved);
    }

    public List<CampaignSpendResponse> getSpendHistory(UUID campaignId) {
        return campaignSpendRepository.findByCampaignIdOrderByRecordedAtDesc(campaignId).stream()
                .map(CampaignSpendResponse::new)
                .collect(Collectors.toList());
    }

    private CampaignResponse toResponse(Campaign campaign) {
        List<Lead> leads = leadRepository.findByCampaignId(campaign.getId());
        BigDecimal totalSpend = campaignSpendRepository.findByCampaignIdOrderByRecordedAtDesc(campaign.getId()).stream()
                .map(CampaignSpend::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return new CampaignResponse(campaign, leads, totalSpend);
    }
}
