package com.scalemint.backend.controller;

import com.scalemint.backend.dto.CreateEmployeeRoleRequest;
import com.scalemint.backend.dto.EmployeeRoleResponse;
import com.scalemint.backend.service.EmployeeRoleService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/employee-roles")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class EmployeeRoleController {

    private final EmployeeRoleService employeeRoleService;

    @GetMapping
    public List<EmployeeRoleResponse> list() {
        return employeeRoleService.list();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public EmployeeRoleResponse create(@Valid @RequestBody CreateEmployeeRoleRequest request) {
        return employeeRoleService.create(request);
    }
}
