package com.scalemint.backend.dto;

import jakarta.validation.constraints.DecimalMin;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;

@Getter
@Setter
public class UpdateServiceDatesRequest {

    @DecimalMin(value = "0", inclusive = true)
    private BigDecimal monthlyFee;

    private LocalDate trialStartDate;
    private LocalDate paidServiceStartDate;
}
