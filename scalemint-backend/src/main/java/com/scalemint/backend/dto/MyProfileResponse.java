package com.scalemint.backend.dto;

import com.scalemint.backend.entity.User;
import lombok.Getter;

import java.util.UUID;

@Getter
public class MyProfileResponse {
    private final UUID id;
    private final String name;
    private final String email;
    private final String role;
    private final String roleCode;
    private final UUID workspaceId;

    public MyProfileResponse(User user) {
        this.id = user.getId();
        this.name = user.getName();
        this.email = user.getEmail();
        this.role = user.getEmployeeRoleDefinition() == null
                ? user.getRole().name().replace('_', ' ')
                : user.getEmployeeRoleDefinition().getName();
        this.roleCode = user.getEmployeeRoleDefinition() == null
                ? user.getRole().name() : user.getEmployeeRoleDefinition().getCode();
        this.workspaceId = user.getWorkspace() != null ? user.getWorkspace().getId() : null;
    }
}
