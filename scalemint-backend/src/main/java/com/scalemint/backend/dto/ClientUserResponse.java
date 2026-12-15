package com.scalemint.backend.dto;

import com.scalemint.backend.entity.User;
import lombok.Getter;

import java.time.LocalDateTime;
import java.util.UUID;

@Getter
public class ClientUserResponse {
    private final UUID id;
    private final String name;
    private final String email;
    private final UUID workspaceId;
    private final String workspaceName;
    private final LocalDateTime createdAt;

    public ClientUserResponse(User user) {
        this.id = user.getId();
        this.name = user.getName();
        this.email = user.getEmail();
        this.workspaceId = user.getWorkspace() != null ? user.getWorkspace().getId() : null;
        this.workspaceName = user.getWorkspace() != null ? user.getWorkspace().getBusinessName() : null;
        this.createdAt = user.getCreatedAt();
    }
}
