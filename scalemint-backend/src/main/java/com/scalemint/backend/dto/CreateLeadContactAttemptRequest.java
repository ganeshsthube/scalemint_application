package com.scalemint.backend.dto;

import com.scalemint.backend.entity.LeadContactAttempt;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class CreateLeadContactAttemptRequest {
    @NotNull
    private LeadContactAttempt.Method method;

    @NotNull
    private LeadContactAttempt.Outcome outcome;

    @Size(max = 1000)
    private String note;
}
