package com.scalemint.backend.controller;

import com.scalemint.backend.dto.ClientUserResponse;
import com.scalemint.backend.dto.CreateClientUserRequest;
import com.scalemint.backend.dto.ResetClientPasswordRequest;
import com.scalemint.backend.service.ClientUserService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/workspaces/{workspaceId}/client-user")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class ClientUserController {

    private final ClientUserService clientUserService;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ClientUserResponse create(@PathVariable UUID workspaceId, @Valid @RequestBody CreateClientUserRequest request) {
        return clientUserService.create(workspaceId, request);
    }

    @GetMapping
    public ClientUserResponse get(@PathVariable UUID workspaceId) {
        return clientUserService.getForWorkspace(workspaceId);
    }

    @PatchMapping("/password")
    public void resetPassword(@PathVariable UUID workspaceId, @Valid @RequestBody ResetClientPasswordRequest request) {
        clientUserService.resetPassword(workspaceId, request.getNewPassword());
    }
}
