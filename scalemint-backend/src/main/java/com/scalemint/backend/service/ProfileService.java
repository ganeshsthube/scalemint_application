package com.scalemint.backend.service;

import com.scalemint.backend.dto.MyProfileResponse;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.repository.UserRepository;
import com.scalemint.backend.security.UserPrincipal;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

// Self-service account management - every role (admin, client, every employee type) manages their
// own name and password through this, never someone else's. Role/salary/email stay admin-controlled
// elsewhere since those are identity/payroll-sensitive, not plain profile fields.
@Service
@RequiredArgsConstructor
public class ProfileService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public MyProfileResponse getMyProfile() {
        return new MyProfileResponse(currentUser());
    }

    public MyProfileResponse updateMyProfile(String name) {
        User user = currentUser();
        user.setName(name);
        User saved = userRepository.save(user);
        return new MyProfileResponse(saved);
    }

    public void changeMyPassword(String currentPassword, String newPassword) {
        User user = currentUser();
        // Deliberately IllegalArgumentException (400), not an auth exception - this is an
        // authenticated request that failed a business check, not an invalid/expired session.
        // The frontend's global 401 handler force-logs-out on 401, which would wrongly log out
        // someone who just mistyped their current password.
        if (!passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
            throw new IllegalArgumentException("Current password is incorrect");
        }
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        user.setCredentialsChangedAt(java.time.Instant.now());
        userRepository.save(user);
    }

    private User currentUser() {
        UserPrincipal principal = (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        return userRepository.findById(principal.getId())
                .orElseThrow(() -> new EntityNotFoundException("User not found: " + principal.getId()));
    }
}
