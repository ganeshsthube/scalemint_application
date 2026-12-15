package com.scalemint.backend.repository;

import com.scalemint.backend.entity.WorkspaceLifecycleHistory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface WorkspaceLifecycleHistoryRepository extends JpaRepository<WorkspaceLifecycleHistory, UUID> {
    List<WorkspaceLifecycleHistory> findByWorkspaceIdOrderByOccurredAtAsc(UUID workspaceId);
    void deleteByWorkspaceId(UUID workspaceId);
}
