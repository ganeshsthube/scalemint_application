package com.scalemint.backend.service;

import com.scalemint.backend.dto.CreateEmployeeRequest;
import com.scalemint.backend.dto.EmployeeResponse;
import com.scalemint.backend.entity.EmployeeRoleDefinition;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.repository.UserRepository;
import com.scalemint.backend.security.UserPrincipal;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.DateTimeException;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class EmployeeService {

    private static final Set<String> EMPLOYEE_CURRENCIES = Set.of("USD", "GBP", "CAD", "AUD", "INR");

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final EmployeeRoleService employeeRoleService;

    @Transactional
    public EmployeeResponse create(CreateEmployeeRequest request) {
        EmployeeRoleDefinition employeeRole;
        if (request.getEmployeeRoleId() != null) {
            employeeRole = employeeRoleService.require(request.getEmployeeRoleId());
        } else if (request.getRole() != null && EmployeeRoleService.isBuiltInEmployeeRole(request.getRole())) {
            employeeRole = employeeRoleService.requireByCode(request.getRole().name());
        } else {
            throw new IllegalArgumentException("Choose a valid employee role");
        }
        if (userRepository.findByEmail(request.getEmail()).isPresent()) {
            throw new IllegalArgumentException("An account with this email already exists");
        }

        String timeZone = request.getTimeZone() == null || request.getTimeZone().isBlank()
                ? "Asia/Kolkata" : request.getTimeZone().trim();
        String currency = request.getCurrency() == null || request.getCurrency().isBlank()
                ? "INR" : request.getCurrency().trim().toUpperCase();
        try {
            ZoneId.of(timeZone);
        } catch (DateTimeException ex) {
            throw new IllegalArgumentException("Select a valid employee time zone");
        }
        if (!EMPLOYEE_CURRENCIES.contains(currency)) {
            throw new IllegalArgumentException("Select a supported employee currency");
        }

        User employee = User.builder()
                .name(request.getName())
                .email(request.getEmail())
                .passwordHash(passwordEncoder.encode(request.getPassword()))
                .role(employeeRole.getIdentityRole())
                .employeeRoleDefinition(employeeRole)
                .salary(request.getSalary())
                .timeZone(timeZone)
                .currency(currency)
                .build();

        User saved = userRepository.save(employee);
        return new EmployeeResponse(saved);
    }

    // Admin-driven reset for an employee who's locked themselves out - mirrors the same
    // capability that already existed for client logins, which employees had no equivalent of.
    public void resetPassword(UUID id, String newPassword) {
        User employee = userRepository.findById(id)
                .filter(this::isEmployee)
                .orElseThrow(() -> new EntityNotFoundException("Employee not found: " + id));
        employee.setPasswordHash(passwordEncoder.encode(newPassword));
        employee.setCredentialsChangedAt(java.time.Instant.now());
        userRepository.save(employee);
    }

    public EmployeeResponse updateSalary(UUID id, BigDecimal salary) {
        User employee = userRepository.findById(id)
                .filter(this::isEmployee)
                .orElseThrow(() -> new EntityNotFoundException("Employee not found: " + id));
        employee.setSalary(salary);
        User saved = userRepository.save(employee);
        return new EmployeeResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<EmployeeResponse> listAll() {
        return userRepository.findAll().stream()
                .filter(this::isEmployee)
                .map(EmployeeResponse::new)
                .toList();
    }

    @Transactional(readOnly = true)
    public EmployeeResponse getById(UUID id) {
        UserPrincipal principal = currentPrincipal();
        if (principal.getRole() != User.Role.ADMIN && !principal.getId().equals(id)) {
            throw new AccessDeniedException("Not authorized for this employee's profile");
        }
        User user = userRepository.findById(id)
                .filter(this::isEmployee)
                .orElseThrow(() -> new EntityNotFoundException("Employee not found: " + id));
        return new EmployeeResponse(user);
    }

    private boolean isEmployee(User user) {
        return EmployeeRoleService.isBuiltInEmployeeRole(user.getRole())
                || (user.getRole() == User.Role.CUSTOM_EMPLOYEE && user.getEmployeeRoleDefinition() != null);
    }

    private UserPrincipal currentPrincipal() {
        return (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }
}
