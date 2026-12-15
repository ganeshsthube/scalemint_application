package com.scalemint.backend.controller;

import com.scalemint.backend.dto.CreateEmployeeRequest;
import com.scalemint.backend.dto.EmployeeResponse;
import com.scalemint.backend.dto.ResetPasswordRequest;
import com.scalemint.backend.dto.UpdateSalaryRequest;
import com.scalemint.backend.service.EmployeeService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/employees")
@RequiredArgsConstructor
public class EmployeeController {

    private final EmployeeService employeeService;

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    public EmployeeResponse create(@Valid @RequestBody CreateEmployeeRequest request) {
        return employeeService.create(request);
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public List<EmployeeResponse> list() {
        return employeeService.listAll();
    }

    // Admins can view any employee; an employee can view their own profile.
    @GetMapping("/{id}")
    public EmployeeResponse getById(@PathVariable UUID id) {
        return employeeService.getById(id);
    }

    @PatchMapping("/{id}/salary")
    @PreAuthorize("hasRole('ADMIN')")
    public EmployeeResponse updateSalary(@PathVariable UUID id, @Valid @RequestBody UpdateSalaryRequest request) {
        return employeeService.updateSalary(id, request.getSalary());
    }

    @PatchMapping("/{id}/password")
    @PreAuthorize("hasRole('ADMIN')")
    public void resetPassword(@PathVariable UUID id, @Valid @RequestBody ResetPasswordRequest request) {
        employeeService.resetPassword(id, request.getNewPassword());
    }
}
