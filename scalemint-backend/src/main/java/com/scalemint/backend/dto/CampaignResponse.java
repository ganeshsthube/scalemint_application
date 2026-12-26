package com.scalemint.backend.dto;

import com.scalemint.backend.entity.Campaign;
import com.scalemint.backend.entity.Lead;
import lombok.Getter;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Getter
public class CampaignResponse {
    private final UUID id;
    private final UUID workspaceId;
    private final String name;
    private final Lead.LeadSource source;
    private final String sourceLabel;
    private final LocalDateTime createdAt;
    private final int leadCount;
    private final int wonCount;
    private final BigDecimal totalSpend;
    private final BigDecimal costPerLead;
    private final BigDecimal costPerClose;
    private final BigDecimal totalRevenue;
    private final BigDecimal roas;

    public CampaignResponse(Campaign campaign, List<Lead> leads, BigDecimal totalSpend) {
        this.id = campaign.getId();
        this.workspaceId = campaign.getWorkspace().getId();
        this.name = campaign.getName();
        this.source = campaign.getSource();
        this.sourceLabel = campaign.getSource().getLabel();
        this.createdAt = campaign.getCreatedAt();
        this.leadCount = leads.size();
        this.wonCount = (int) leads.stream().filter(l -> l.getStage() == Lead.LeadStage.WON).count();
        this.totalSpend = totalSpend;
        this.costPerLead = divide(totalSpend, leadCount);
        this.costPerClose = divide(totalSpend, wonCount);
        this.totalRevenue = leads.stream()
                .filter(l -> l.getStage() == Lead.LeadStage.WON && l.getDealValue() != null)
                .map(Lead::getDealValue)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        this.roas = (totalSpend == null || totalSpend.compareTo(BigDecimal.ZERO) == 0)
                ? null
                : totalRevenue.divide(totalSpend, 2, RoundingMode.HALF_UP);
    }

    private static BigDecimal divide(BigDecimal amount, int count) {
        if (count == 0 || amount == null || amount.compareTo(BigDecimal.ZERO) == 0) {
            return null;
        }
        return amount.divide(BigDecimal.valueOf(count), 2, RoundingMode.HALF_UP);
    }
}
