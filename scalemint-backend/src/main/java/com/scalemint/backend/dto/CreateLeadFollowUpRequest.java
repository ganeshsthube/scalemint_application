package com.scalemint.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

public record CreateLeadFollowUpRequest(
        @NotBlank @Size(max = 200) String action,
        @NotNull Instant dueAt,
        UUID assignedToId
) {}
