package com.scalemint.backend.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

@Getter
@Setter
public class AddCampaignSpendRequest {

    @NotNull
    @Positive
    private BigDecimal amount;

    private String periodLabel;
}
