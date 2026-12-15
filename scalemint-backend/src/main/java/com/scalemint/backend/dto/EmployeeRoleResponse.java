package com.scalemint.backend.dto;

import com.scalemint.backend.entity.EmployeeRoleDefinition;

import java.util.UUID;

public record EmployeeRoleResponse(UUID id, String code, String name, boolean systemRole) {
    public EmployeeRoleResponse(EmployeeRoleDefinition role) {
        this(role.getId(), role.getCode(), role.getName(), role.isSystemRole());
    }
}
