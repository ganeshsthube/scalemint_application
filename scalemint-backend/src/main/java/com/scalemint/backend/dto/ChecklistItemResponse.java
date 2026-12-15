package com.scalemint.backend.dto;

import com.scalemint.backend.entity.ChecklistItem;
import lombok.Getter;

import java.time.LocalDateTime;
import java.util.UUID;

@Getter
public class ChecklistItemResponse {
    private final UUID id;
    private final UUID workspaceId;
    private final String itemName;
    private final String description;
    private final Integer sortOrder;
    private final ChecklistItem.StepType stepType;
    private final ChecklistItem.ResponsibleParty responsibleParty;
    private final ChecklistItem.ItemStatus status;
    private final LocalDateTime completedAt;
    private final String completedByName;

    public ChecklistItemResponse(ChecklistItem item) {
        this.id = item.getId();
        this.workspaceId = item.getWorkspace().getId();
        this.itemName = item.getItemName();
        this.description = item.getDescription();
        this.sortOrder = item.getSortOrder();
        this.stepType = item.getStepType();
        this.responsibleParty = item.getResponsibleParty();
        this.status = item.getStatus();
        this.completedAt = item.getCompletedAt();
        this.completedByName = item.getCompletedBy() != null
                ? (item.getCompletedBy().getName() != null ? item.getCompletedBy().getName() : item.getCompletedBy().getEmail())
                : null;
    }
}
