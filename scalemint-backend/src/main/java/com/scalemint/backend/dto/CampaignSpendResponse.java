package com.scalemint.backend.dto;

import com.scalemint.backend.entity.CampaignSpend;
import lombok.Getter;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

@Getter
public class CampaignSpendResponse {
    private final UUID id;
    private final BigDecimal amount;
    private final String periodLabel;
    private final LocalDateTime recordedAt;

    public CampaignSpendResponse(CampaignSpend spend) {
        this.id = spend.getId();
        this.amount = spend.getAmount();
        this.periodLabel = spend.getPeriodLabel();
        this.recordedAt = spend.getRecordedAt();
    }
}
