package com.scalemint.backend.repository;

import com.scalemint.backend.entity.ClientPaymentStatusHistory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface ClientPaymentStatusHistoryRepository extends JpaRepository<ClientPaymentStatusHistory, UUID> {
    List<ClientPaymentStatusHistory> findByPaymentIdOrderByChangedAtAsc(UUID paymentId);
    @Modifying
    @Query("delete from ClientPaymentStatusHistory history where history.payment.workspace.id = :workspaceId")
    void deleteByWorkspaceId(@Param("workspaceId") UUID workspaceId);
}
