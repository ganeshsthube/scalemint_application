package com.scalemint.backend.repository;

import com.scalemint.backend.entity.Campaign;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CampaignRepository extends JpaRepository<Campaign, UUID> {
    List<Campaign> findByWorkspaceId(UUID workspaceId);
    Optional<Campaign> findByWorkspaceIdAndNameIgnoreCase(UUID workspaceId, String name);
    void deleteByWorkspaceId(UUID workspaceId);
}
