package com.scalemint.backend.service;

import com.scalemint.backend.dto.CreateEmployeeRoleRequest;
import com.scalemint.backend.dto.EmployeeRoleResponse;
import com.scalemint.backend.entity.EmployeeRoleDefinition;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.repository.EmployeeRoleDefinitionRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class EmployeeRoleService {

    private static final Set<User.Role> BUILT_IN_EMPLOYEE_ROLES = Set.of(
            User.Role.SALES_CLOSER, User.Role.ACCOUNT_MANAGER, User.Role.MEDIA_BUYER,
            User.Role.DEVELOPER, User.Role.DESIGNER
    );

    private final EmployeeRoleDefinitionRepository repository;

    @Transactional(readOnly = true)
    public List<EmployeeRoleResponse> list() {
        return repository.findAllByOrderByNameAsc().stream().map(EmployeeRoleResponse::new).toList();
    }

    @Transactional
    public EmployeeRoleResponse create(CreateEmployeeRoleRequest request) {
        String name = request.getName().trim().replaceAll("\\s+", " ");
        String code = toCode(name);
        if (repository.existsByCode(code)) {
            throw new IllegalArgumentException("An employee role with this name already exists");
        }
        try {
            return new EmployeeRoleResponse(repository.save(EmployeeRoleDefinition.builder()
                    .name(name).code(code).identityRole(User.Role.CUSTOM_EMPLOYEE).systemRole(false).build()));
        } catch (DataIntegrityViolationException exception) {
            throw new IllegalArgumentException("An employee role with this name already exists");
        }
    }

    @Transactional(readOnly = true)
    public EmployeeRoleDefinition require(UUID id) {
        return repository.findById(id).orElseThrow(() -> new EntityNotFoundException("Employee role not found: " + id));
    }

    @Transactional(readOnly = true)
    public EmployeeRoleDefinition requireByCode(String code) {
        return repository.findByCode(code).orElseThrow(() -> new IllegalArgumentException("Select a valid employee role"));
    }

    public static boolean isBuiltInEmployeeRole(User.Role role) {
        return BUILT_IN_EMPLOYEE_ROLES.contains(role);
    }

    private String toCode(String name) {
        String code = Normalizer.normalize(name, Normalizer.Form.NFKD).replaceAll("\\p{M}", "")
                .toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]+", "_").replaceAll("^_+|_+$", "");
        if (code.isBlank()) throw new IllegalArgumentException("Enter a role name containing letters or numbers");
        if (java.util.Arrays.stream(User.Role.values()).anyMatch(role -> role.name().equals(code))) {
            throw new IllegalArgumentException("That name is reserved for a built-in ScaleMint role");
        }
        return code;
    }
}
