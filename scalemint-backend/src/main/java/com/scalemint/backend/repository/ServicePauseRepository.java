package com.scalemint.backend.repository;

import com.scalemint.backend.entity.ServicePause;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ServicePauseRepository extends JpaRepository<ServicePause, UUID> {
    @Query("select distinct pause.workspace.id from ServicePause pause where pause.workspace.id in :ids and pause.resumedAt is null")
    List<UUID> findPausedWorkspaceIds(@Param("ids") List<UUID> workspaceIds);

    List<ServicePause> findByWorkspaceIdOrderByPausedAtDesc(UUID workspaceId);
    List<ServicePause> findByResumedAtIsNull();
    Optional<ServicePause> findByWorkspaceIdAndResumedAtIsNull(UUID workspaceId);
    List<ServicePause> findByWorkspaceIdAndPausedAtGreaterThanEqual(UUID workspaceId, LocalDate since);
    void deleteByWorkspaceId(UUID workspaceId);
}
