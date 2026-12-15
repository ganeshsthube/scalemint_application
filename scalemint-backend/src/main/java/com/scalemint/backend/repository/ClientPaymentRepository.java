package com.scalemint.backend.repository;

import com.scalemint.backend.entity.ClientPayment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ClientPaymentRepository extends JpaRepository<ClientPayment, UUID> {
    @Query("select distinct payment.workspace.id from ClientPayment payment where payment.workspace.id in :ids and payment.monthNumber = 1 and payment.status = :status")
    List<UUID> findFirstMonthWorkspaceIdsByStatus(@Param("ids") List<UUID> workspaceIds,
                                                 @Param("status") ClientPayment.PaymentStatus status);

    List<ClientPayment> findByWorkspaceIdOrderByMonthNumberAsc(UUID workspaceId);
    List<ClientPayment> findByWorkspaceIdAndMonthNumberOrderByCreatedAtAsc(UUID workspaceId, Integer monthNumber);
    Optional<ClientPayment> findByWorkspaceIdAndMonthNumber(UUID workspaceId, Integer monthNumber);
    List<ClientPayment> findByWorkspaceIdAndStatus(UUID workspaceId, ClientPayment.PaymentStatus status);
    List<ClientPayment> findByStatus(ClientPayment.PaymentStatus status);
    Optional<ClientPayment> findTopByWorkspaceIdOrderByMonthNumberDesc(UUID workspaceId);
    void deleteByWorkspaceId(UUID workspaceId);
}
