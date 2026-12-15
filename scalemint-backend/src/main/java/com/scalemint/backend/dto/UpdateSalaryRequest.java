package com.scalemint.backend.dto;

import jakarta.validation.constraints.DecimalMin;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

@Getter
@Setter
public class UpdateSalaryRequest {

    @DecimalMin(value = "0", inclusive = true)
    private BigDecimal salary;
}
