package com.scalemint.backend.config;

import com.scalemint.backend.entity.EmployeeRoleDefinition;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.repository.EmployeeRoleDefinitionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Locale;

/** Seeds the established ScaleMint roles without changing their stable codes or behavior. */
@Component
@RequiredArgsConstructor
public class EmployeeRoleSeeder implements CommandLineRunner {

    private final EmployeeRoleDefinitionRepository repository;

    @Override
    public void run(String... args) {
        List.of(User.Role.SALES_CLOSER, User.Role.ACCOUNT_MANAGER, User.Role.MEDIA_BUYER,
                User.Role.DEVELOPER, User.Role.DESIGNER).forEach(role -> {
            if (!repository.existsByCode(role.name())) {
                repository.save(EmployeeRoleDefinition.builder()
                        .code(role.name())
                        .name(displayName(role))
                        .systemRole(true)
                        .identityRole(role)
                        .build());
            }
        });
    }

    private String displayName(User.Role role) {
        String[] words = role.name().toLowerCase(Locale.ROOT).split("_");
        return java.util.Arrays.stream(words)
                .map(word -> Character.toUpperCase(word.charAt(0)) + word.substring(1))
                .collect(java.util.stream.Collectors.joining(" "));
    }
}
