package com.scalemint.backend.dto;

import com.scalemint.backend.entity.WorkspaceAssignment;
import jakarta.validation.constraints.DecimalMin;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

@Getter
@Setter
public class UpdateAssignmentPayoutRuleRequest {

    // Leave all three null to clear the payout rule for this assignment
    private WorkspaceAssignment.PayoutType payoutType;

    @DecimalMin(value = "0", inclusive = true)
    private BigDecimal payoutRate;

    private WorkspaceAssignment.PayoutFrequency payoutFrequency;
}
