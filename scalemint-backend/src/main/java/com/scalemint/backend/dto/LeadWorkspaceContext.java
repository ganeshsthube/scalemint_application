package com.scalemint.backend.dto;

import java.util.UUID;

public record LeadWorkspaceContext(UUID id, String businessName, String currency, String timeZone) {}
