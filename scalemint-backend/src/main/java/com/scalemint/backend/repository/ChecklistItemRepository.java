package com.scalemint.backend.repository;

import com.scalemint.backend.entity.ChecklistItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ChecklistItemRepository extends JpaRepository<ChecklistItem, UUID> {
    List<ChecklistItem> findByWorkspaceIdOrderBySortOrderAsc(UUID workspaceId);
    List<ChecklistItem> findByWorkspaceIdAndStatus(UUID workspaceId, ChecklistItem.ItemStatus status);
    void deleteByWorkspaceId(UUID workspaceId);
}
