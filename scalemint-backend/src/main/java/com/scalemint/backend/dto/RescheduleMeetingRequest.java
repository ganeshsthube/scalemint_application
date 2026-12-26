package com.scalemint.backend.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@Getter
@Setter
public class RescheduleMeetingRequest {
    @NotNull
    private LocalDateTime scheduledAt;

    @NotBlank
    private String timezone;

    @Min(15)
    @Max(240)
    private Integer durationMinutes;

    private String meetingLink;
}
