package com.scalemint.backend.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@Getter
@Setter
public class CreateTrialRequest {

    @NotNull
    @Min(15)
    @Max(15)
    private Integer durationDays;

    @NotNull
    private LocalDateTime startedAt;

    @NotBlank
    @Size(max = 100)
    private String timeZone;

    @NotBlank
    @Size(max = 2000)
    private String launchEvidence;
}
