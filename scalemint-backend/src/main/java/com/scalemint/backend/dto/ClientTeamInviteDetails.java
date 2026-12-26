package com.scalemint.backend.dto;

import java.time.Instant;

public record ClientTeamInviteDetails(String name, String email, String workspaceName, Instant expiresAt) {}
