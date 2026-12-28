package com.scalemint.backend.dto;

import com.scalemint.backend.entity.Trial;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDate;

@Getter
@Setter
public class UpdateTrialOutcomeRequest {

    @NotNull
    private Trial.TrialOutcome outcome;

    private LocalDate paidServiceStartDate;
}
