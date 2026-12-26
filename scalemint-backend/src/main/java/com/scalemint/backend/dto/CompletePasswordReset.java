package com.scalemint.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CompletePasswordReset(
        @NotBlank @Size(max = 128) String token,
        @NotBlank @Size(min = 8, max = 128) String newPassword) {}
