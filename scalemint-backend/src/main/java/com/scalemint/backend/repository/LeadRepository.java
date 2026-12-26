package com.scalemint.backend.repository;

import com.scalemint.backend.entity.Lead;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.time.LocalDateTime;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface LeadRepository extends JpaRepository<Lead, UUID>, JpaSpecificationExecutor<Lead> {
    List<Lead> findByWorkspaceId(UUID workspaceId);
    List<Lead> findByWorkspaceIdAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(
            UUID workspaceId, LocalDateTime start, LocalDateTime end);
    List<Lead> findByWorkspaceIdAndStage(UUID workspaceId, Lead.LeadStage stage);
    List<Lead> findByNotifiedAtIsNull();
    List<Lead> findByFollowUpAtLessThanEqualAndFollowUpReminderSentAtIsNullAndStageNotIn(
            Instant dueAt, Collection<Lead.LeadStage> excludedStages);
    boolean existsByWorkspaceIdAndPhone(UUID workspaceId, String phone);
    boolean existsByWorkspaceIdAndEmail(UUID workspaceId, String email);
    boolean existsByWorkspaceIdAndSourceAndExternalLeadId(UUID workspaceId, Lead.LeadSource source, String externalLeadId);
    java.util.Optional<Lead> findByWorkspaceIdAndSourceAndExternalLeadId(UUID workspaceId, Lead.LeadSource source, String externalLeadId);
    List<Lead> findByWorkspaceIdAndSource(UUID workspaceId, Lead.LeadSource source);
    void deleteByWorkspaceId(UUID workspaceId);
    List<Lead> findByCampaignId(UUID campaignId);
}
