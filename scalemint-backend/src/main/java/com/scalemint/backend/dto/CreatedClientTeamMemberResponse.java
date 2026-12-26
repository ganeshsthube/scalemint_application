package com.scalemint.backend.dto;

public record CreatedClientTeamMemberResponse(ClientTeamResponse.Member member, String initialPassword) {}
