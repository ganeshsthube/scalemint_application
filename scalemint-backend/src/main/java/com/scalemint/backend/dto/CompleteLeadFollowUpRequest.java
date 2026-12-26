package com.scalemint.backend.dto;

import com.scalemint.backend.entity.LeadContactAttempt;
import com.scalemint.backend.entity.LeadFollowUp;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CompleteLeadFollowUpRequest(
        @NotNull LeadFollowUp.Outcome outcome,
        LeadContactAttempt.Method contactMethod,
        @Size(max = 1000) String note
) {}
