package com.scalemint.backend.repository;

import com.scalemint.backend.entity.WorkspaceAssignment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface WorkspaceAssignmentRepository extends JpaRepository<WorkspaceAssignment, UUID> {
    List<WorkspaceAssignment> findByWorkspaceId(UUID workspaceId);
    List<WorkspaceAssignment> findByEmployeeId(UUID employeeId);
    List<WorkspaceAssignment> findByWorkspaceIdAndRole(UUID workspaceId, String role);
    void deleteByWorkspaceId(UUID workspaceId);
}
