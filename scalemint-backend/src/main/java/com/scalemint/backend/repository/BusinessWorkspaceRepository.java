package com.scalemint.backend.repository;

import com.scalemint.backend.entity.BusinessWorkspace;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface BusinessWorkspaceRepository extends JpaRepository<BusinessWorkspace, UUID> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select workspace from BusinessWorkspace workspace where workspace.id = :id")
    Optional<BusinessWorkspace> findByIdForUpdate(@Param("id") UUID id);

    List<BusinessWorkspace> findByLifecycleStage(BusinessWorkspace.LifecycleStage stage);
    List<BusinessWorkspace> findBySalesCloserId(UUID salesCloserId);
    List<BusinessWorkspace> findByCountry(String country);
    List<BusinessWorkspace> findByPaidServiceStartDateIsNotNull();
    Optional<BusinessWorkspace> findByWebhookKey(String webhookKey);
}
