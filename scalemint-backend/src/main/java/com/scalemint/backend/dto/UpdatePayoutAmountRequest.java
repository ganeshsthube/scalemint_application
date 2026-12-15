package com.scalemint.backend.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

@Getter
@Setter
public class UpdatePayoutAmountRequest {

    @NotNull
    @DecimalMin(value = "0", inclusive = true)
    private BigDecimal amount;
}
