package com.scalemint.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User {

    @Id
    @GeneratedValue
    private UUID id;

    private String name;

    @Column(nullable = false, unique = true)
    private String email;

    @Column(nullable = false)
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Role role;

    // Set for CLIENT role only; null for ScaleMint staff
    @ManyToOne
    @JoinColumn(name = "workspace_id")
    private BusinessWorkspace workspace;

    // Canonical employee role record. `role` remains the security identity used by existing access checks.
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "employee_role_id")
    private EmployeeRoleDefinition employeeRoleDefinition;

    // Set for ScaleMint staff only; null for ADMIN/CLIENT. Currency is the employee's configured profile currency.
    private BigDecimal salary;

    // Employee profile preferences. Nullable on existing rows; API responses supply defaults.
    @Column(length = 80)
    private String timeZone;

    @Column(length = 3)
    private String currency;

    @CreationTimestamp
    private LocalDateTime createdAt;

    public enum Role {
        ADMIN, CLIENT, SALES_CLOSER, ACCOUNT_MANAGER, MEDIA_BUYER, DEVELOPER, DESIGNER, CUSTOM_EMPLOYEE
    }
}
