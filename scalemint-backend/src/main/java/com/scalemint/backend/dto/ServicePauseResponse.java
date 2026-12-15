package com.scalemint.backend.dto;

import com.scalemint.backend.entity.ServicePause;
import lombok.Getter;

import java.time.LocalDate;
import java.util.UUID;

@Getter
public class ServicePauseResponse {
    private final UUID id;
    private final UUID workspaceId;
    private final LocalDate pausedAt;
    private final LocalDate resumedAt;
    private final String reason;

    public ServicePauseResponse(ServicePause pause) {
        this.id = pause.getId();
        this.workspaceId = pause.getWorkspace().getId();
        this.pausedAt = pause.getPausedAt();
        this.resumedAt = pause.getResumedAt();
        this.reason = pause.getReason();
    }
}
