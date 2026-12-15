package com.scalemint.backend.repository;

import com.scalemint.backend.entity.CampaignSpend;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public interface CampaignSpendRepository extends JpaRepository<CampaignSpend, UUID> {
    List<CampaignSpend> findByCampaignIdOrderByRecordedAtDesc(UUID campaignId);
    List<CampaignSpend> findByCampaign_WorkspaceIdAndRecordedAtGreaterThanEqualAndRecordedAtLessThan(
            UUID workspaceId, LocalDateTime start, LocalDateTime end);
    void deleteByCampaignId(UUID campaignId);
    void deleteByCampaign_WorkspaceId(UUID workspaceId);
}
