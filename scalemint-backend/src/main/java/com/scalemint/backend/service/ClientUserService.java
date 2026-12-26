package com.scalemint.backend.service;

import com.scalemint.backend.dto.ClientUserResponse;
import com.scalemint.backend.dto.CreateClientUserRequest;
import com.scalemint.backend.entity.BusinessWorkspace;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.repository.BusinessWorkspaceRepository;
import com.scalemint.backend.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ClientUserService {

    private final UserRepository userRepository;
    private final BusinessWorkspaceRepository workspaceRepository;
    private final PasswordEncoder passwordEncoder;
    private final ResendEmailService emailService;

    public ClientUserResponse create(UUID workspaceId, CreateClientUserRequest request) {
        BusinessWorkspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));

        if (userRepository.findByEmail(request.getEmail()).isPresent()) {
            throw new IllegalArgumentException("An account with this email already exists");
        }

        User clientUser = User.builder()
                .name(request.getName())
                .email(request.getEmail())
                .passwordHash(passwordEncoder.encode(request.getPassword()))
                .role(User.Role.CLIENT)
                .workspace(workspace)
                .build();

        User saved = userRepository.save(clientUser);
        emailService.sendNotice(saved.getEmail(), "Your ScaleMint client access is ready",
                "Welcome to ScaleMint", "Your client workspace login is ready. Sign in using the credentials shared by your ScaleMint contact.",
                "/login");
        return new ClientUserResponse(saved);
    }

    public ClientUserResponse getForWorkspace(UUID workspaceId) {
        User clientUser = userRepository.findByWorkspaceIdAndRole(workspaceId, User.Role.CLIENT)
                .orElseThrow(() -> new EntityNotFoundException("No client login exists for this workspace"));
        return new ClientUserResponse(clientUser);
    }

    // Admin privilege: sets a new password directly, no current-password check, since the admin
    // isn't the account owner (unlike ProfileService.changeMyPassword, which is self-service).
    public void resetPassword(UUID workspaceId, String newPassword) {
        User clientUser = userRepository.findByWorkspaceIdAndRole(workspaceId, User.Role.CLIENT)
                .orElseThrow(() -> new EntityNotFoundException("No client login exists for this workspace"));
        clientUser.setPasswordHash(passwordEncoder.encode(newPassword));
        clientUser.setCredentialsChangedAt(java.time.Instant.now());
        userRepository.save(clientUser);
        emailService.sendNotice(clientUser.getEmail(), "Your ScaleMint password was changed",
                "Password updated", "An administrator changed the password for your ScaleMint account. If you did not expect this, contact your ScaleMint representative.",
                "/login");
    }

    public List<ClientUserResponse> listAll() {
        return userRepository.findByRole(User.Role.CLIENT).stream()
                .map(ClientUserResponse::new)
                .collect(Collectors.toList());
    }
}
