package com.scalemint.backend.dto;

import com.scalemint.backend.entity.Campaign;
import com.scalemint.backend.entity.Lead;

import java.util.UUID;

public record LeadCampaignOption(UUID id, String name, Lead.LeadSource source) {
    public LeadCampaignOption(Campaign campaign) {
        this(campaign.getId(), campaign.getName(), campaign.getSource());
    }
}
