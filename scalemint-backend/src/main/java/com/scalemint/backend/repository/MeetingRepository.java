package com.scalemint.backend.repository;

import com.scalemint.backend.entity.Meeting;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MeetingRepository extends JpaRepository<Meeting, UUID> {
    List<Meeting> findByWorkspaceId(UUID workspaceId);
    List<Meeting> findByAssignedUserId(UUID assignedUserId);
    Optional<Meeting> findByChecklistItemId(UUID checklistItemId);
    void deleteByWorkspaceId(UUID workspaceId);
}
