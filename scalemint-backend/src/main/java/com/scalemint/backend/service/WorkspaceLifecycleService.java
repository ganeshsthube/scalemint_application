package com.scalemint.backend.service;

import com.scalemint.backend.dto.WorkspaceLifecycleHistoryResponse;
import com.scalemint.backend.entity.BusinessWorkspace;
import com.scalemint.backend.entity.WorkspaceLifecycleHistory;
import com.scalemint.backend.repository.BusinessWorkspaceRepository;
import com.scalemint.backend.repository.WorkspaceAssignmentRepository;
import com.scalemint.backend.repository.WorkspaceLifecycleHistoryRepository;
import com.scalemint.backend.security.UserPrincipal;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class WorkspaceLifecycleService {

    private final BusinessWorkspaceRepository workspaceRepository;
    private final WorkspaceLifecycleHistoryRepository historyRepository;
    private final WorkspaceAssignmentRepository assignmentRepository;

    @Transactional
    public BusinessWorkspace changeStage(BusinessWorkspace workspace, BusinessWorkspace.LifecycleStage next, String event) {
        if (workspace.getLifecycleStage() == next) return workspace;
        workspace.setLifecycleStage(next);
        BusinessWorkspace saved = workspaceRepository.save(workspace);
        historyRepository.save(WorkspaceLifecycleHistory.builder()
                .workspace(saved)
                .stage(next)
                .occurredAt(Instant.now())
                .event(event)
                .build());
        return saved;
    }

    public List<WorkspaceLifecycleHistoryResponse> history(UUID workspaceId) {
        assertCanAccess(workspaceId);
        return historyRepository.findByWorkspaceIdOrderByOccurredAtAsc(workspaceId).stream()
                .map(WorkspaceLifecycleHistoryResponse::new)
                .toList();
    }

    private void assertCanAccess(UUID workspaceId) {
        UserPrincipal principal = (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        if (principal.getRole() == com.scalemint.backend.entity.User.Role.ADMIN) return;
        if (principal.getRole() == com.scalemint.backend.entity.User.Role.CLIENT
                && workspaceId.equals(principal.getWorkspaceId())) return;
        boolean assigned = assignmentRepository.findByEmployeeId(principal.getId()).stream()
                .anyMatch(item -> item.getWorkspace().getId().equals(workspaceId));
        if (!assigned) throw new AccessDeniedException("Not authorized for this workspace");
    }
}
