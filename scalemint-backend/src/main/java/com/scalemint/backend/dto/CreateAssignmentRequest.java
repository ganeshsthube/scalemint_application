package com.scalemint.backend.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

@Getter
@Setter
public class CreateAssignmentRequest {

    @NotNull
    private UUID employeeId;

    @NotNull
    private String role;
}
