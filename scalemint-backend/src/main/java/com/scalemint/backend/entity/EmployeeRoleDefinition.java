package com.scalemint.backend.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;
import java.util.UUID;

/** A real team role. Built-in codes preserve business automation; custom roles use standard staff access. */
@Entity
@Table(name = "employee_roles")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class EmployeeRoleDefinition {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(nullable = false, length = 80)
    private String name;

    @Column(nullable = false, unique = true, length = 90)
    private String code;

    @Column(nullable = false)
    @Builder.Default
    private boolean systemRole = false;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private User.Role identityRole;

    @CreationTimestamp
    private LocalDateTime createdAt;
}
