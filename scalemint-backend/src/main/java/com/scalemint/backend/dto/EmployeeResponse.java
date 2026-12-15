package com.scalemint.backend.dto;

import com.scalemint.backend.entity.User;
import lombok.Getter;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

@Getter
public class EmployeeResponse {
    private final UUID id;
    private final String name;
    private final String email;
    private final String role;
    private final String roleName;
    private final User.Role identityRole;
    private final BigDecimal salary;
    private final String timeZone;
    private final String currency;
    private final LocalDateTime createdAt;

    public EmployeeResponse(User user) {
        this.id = user.getId();
        this.name = user.getName();
        this.email = user.getEmail();
        this.role = user.getEmployeeRoleDefinition() == null ? user.getRole().name() : user.getEmployeeRoleDefinition().getCode();
        this.roleName = user.getEmployeeRoleDefinition() == null
                ? user.getRole().name().replace('_', ' ')
                : user.getEmployeeRoleDefinition().getName();
        this.identityRole = user.getRole();
        this.salary = user.getSalary();
        this.timeZone = user.getTimeZone() == null ? "Asia/Kolkata" : user.getTimeZone();
        this.currency = user.getCurrency() == null ? "INR" : user.getCurrency();
        this.createdAt = user.getCreatedAt();
    }
}
