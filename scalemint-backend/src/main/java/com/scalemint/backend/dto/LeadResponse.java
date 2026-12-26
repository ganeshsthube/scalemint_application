package com.scalemint.backend.dto;

import com.scalemint.backend.entity.Lead;
import lombok.Getter;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

@Getter
public class LeadResponse {
    private final UUID id;
    private final UUID workspaceId;
    private final String name;
    private final String phone;
    private final String email;
    private final Lead.LeadSource source;
    private final String sourceLabel;
    private final String campaignName;
    private final UUID campaignId;
    private final String serviceLine;
    private final String location;
    private final Lead.LeadStage stage;
    private final BigDecimal dealValue;
    private final Lead.LostReason lostReason;
    private final String notes;
    private final String nextAction;
    private final java.time.Instant followUpAt;
    private final LocalDateTime createdAt;
    private final java.time.Instant sourceSubmittedAt;
    private final UUID ownerId;
    private final String labels;
    private final String currentlyInsured;
    private final String purchaseTimeline;
    private final Lead.QualityFlag qualityFlag;
    private final java.util.Map<String, String> customFields;
    private final java.util.Map<String, String> attribution;
    private final String consentText;
    private final LocalDateTime consentTimestamp;

    public LeadResponse(Lead lead) {
        this.id = lead.getId();
        this.workspaceId = lead.getWorkspace().getId();
        this.name = lead.getName();
        this.phone = lead.getPhone();
        this.email = lead.getEmail();
        this.source = lead.getSource();
        this.sourceLabel = lead.getSource().getLabel();
        this.campaignName = lead.getCampaignName();
        this.campaignId = lead.getCampaign() != null ? lead.getCampaign().getId() : null;
        this.serviceLine = lead.getServiceLine();
        this.location = lead.getLocation();
        this.stage = lead.getStage();
        this.dealValue = lead.getDealValue();
        this.lostReason = lead.getLostReason();
        this.notes = lead.getNotes();
        this.nextAction = lead.getNextAction();
        this.followUpAt = lead.getFollowUpAt();
        this.createdAt = lead.getCreatedAt();
        this.sourceSubmittedAt = lead.getSourceSubmittedAt();
        this.ownerId = lead.getOwnerId();
        this.labels = lead.getLabels();
        this.currentlyInsured = lead.getCurrentlyInsured();
        this.purchaseTimeline = lead.getPurchaseTimeline();
        this.qualityFlag = lead.getQualityFlag();
        this.customFields = lead.getCustomFields() == null ? java.util.Map.of() : java.util.Map.copyOf(lead.getCustomFields());
        this.attribution = lead.getAttribution() == null ? java.util.Map.of() : java.util.Map.copyOf(lead.getAttribution());
        this.consentText = lead.getConsentText();
        this.consentTimestamp = lead.getConsentTimestamp();
    }
}
