package com.scalemint.backend.dto;

import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

public record UpdateLeadFollowUpRequest(
        @Size(max = 200) String action,
        Instant dueAt,
        UUID assignedToId,
        boolean clearAssignee
) {}
