package com.scalemint.backend.repository;

import com.scalemint.backend.entity.LeadStageHistory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public interface LeadStageHistoryRepository extends JpaRepository<LeadStageHistory, UUID> {
    List<LeadStageHistory> findTop50ByLeadIdOrderByTransitionedAtDescIdDesc(UUID leadId);
    List<LeadStageHistory> findByLead_WorkspaceIdAndLead_CreatedAtGreaterThanEqualAndLead_CreatedAtLessThan(
            UUID workspaceId, LocalDateTime start, LocalDateTime end);
}
