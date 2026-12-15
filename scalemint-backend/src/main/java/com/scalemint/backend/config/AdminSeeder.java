package com.scalemint.backend.config;

import com.scalemint.backend.entity.User;
import com.scalemint.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Creates the first ADMIN user on startup if none exists yet.
 * Set ADMIN_SEED_EMAIL / ADMIN_SEED_PASSWORD env vars, restart once, then unset them.
 */
@Component
@RequiredArgsConstructor
public class AdminSeeder implements CommandLineRunner {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${admin.seed.email}")
    private String seedEmail;

    @Value("${admin.seed.password}")
    private String seedPassword;

    @Override
    public void run(String... args) {
        if (userRepository.existsByRole(User.Role.ADMIN)) {
            return;
        }
        if (seedPassword == null || seedPassword.isBlank()) {
            System.out.println("No ADMIN_SEED_PASSWORD set - skipping admin user creation. "
                    + "Set ADMIN_SEED_PASSWORD and restart to create the first admin login.");
            return;
        }
        User admin = User.builder()
                .email(seedEmail)
                .passwordHash(passwordEncoder.encode(seedPassword))
                .role(User.Role.ADMIN)
                .build();
        userRepository.save(admin);
        System.out.println("Seeded initial ADMIN user: " + seedEmail);
    }
}
