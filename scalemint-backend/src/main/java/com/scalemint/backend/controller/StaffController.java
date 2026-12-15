package com.scalemint.backend.controller;

import com.scalemint.backend.dto.StaffResponse;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

// Admin + every employee role, for pickers like "who's invited to this meeting" -
// deliberately excludes CLIENT users.
@RestController
@RequestMapping("/api/staff")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class StaffController {

    private final UserRepository userRepository;

    @GetMapping
    @Transactional(readOnly = true)
    public List<StaffResponse> list() {
        return userRepository.findAll().stream()
                .filter(u -> u.getRole() != User.Role.CLIENT)
                .map(StaffResponse::new)
                .collect(Collectors.toList());
    }
}
