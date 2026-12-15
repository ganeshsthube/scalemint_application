package com.scalemint.backend.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;

@Getter
@Setter
public class UpdateClientPaymentRequest {

    @NotNull
    private LocalDate dueDate;

    @NotNull
    @DecimalMin(value = "0", inclusive = false)
    private BigDecimal amount;
}
