package com.scalemint.backend.dto;

import com.scalemint.backend.entity.BusinessWorkspace;
import com.scalemint.backend.entity.WorkspaceLifecycleHistory;
import lombok.Getter;

import java.time.Instant;
import java.util.UUID;

@Getter
public class WorkspaceLifecycleHistoryResponse {
    private final UUID id;
    private final BusinessWorkspace.LifecycleStage stage;
    private final Instant occurredAt;
    private final String event;

    public WorkspaceLifecycleHistoryResponse(WorkspaceLifecycleHistory history) {
        this.id = history.getId();
        this.stage = history.getStage();
        this.occurredAt = history.getOccurredAt();
        this.event = history.getEvent();
    }
}
