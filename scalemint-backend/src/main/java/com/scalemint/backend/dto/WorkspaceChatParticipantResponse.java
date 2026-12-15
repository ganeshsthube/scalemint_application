package com.scalemint.backend.dto;

import com.scalemint.backend.entity.User;

import java.util.UUID;

public record WorkspaceChatParticipantResponse(UUID id, String name, String role, String roleName) {
    public WorkspaceChatParticipantResponse(User user) {
        this(user.getId(), user.getName() == null || user.getName().isBlank() ? user.getEmail() : user.getName(),
                user.getEmployeeRoleDefinition() == null ? user.getRole().name() : user.getEmployeeRoleDefinition().getCode(),
                user.getEmployeeRoleDefinition() == null
                        ? user.getRole().name().replace('_', ' ')
                        : user.getEmployeeRoleDefinition().getName());
    }
}
