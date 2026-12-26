package com.scalemint.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AcceptClientTeamInvitationRequest(
        @NotBlank String token,
        @NotBlank @Size(min = 8, max = 128) String password
) {}
