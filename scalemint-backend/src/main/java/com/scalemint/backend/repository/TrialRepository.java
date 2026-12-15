package com.scalemint.backend.repository;

import com.scalemint.backend.entity.Trial;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.List;
import java.util.UUID;

public interface TrialRepository extends JpaRepository<Trial, UUID> {
    Optional<Trial> findByWorkspaceId(UUID workspaceId);
    List<Trial> findByOutcomeIsNullAndStartedAtIsNotNull();
    void deleteByWorkspaceId(UUID workspaceId);
}
