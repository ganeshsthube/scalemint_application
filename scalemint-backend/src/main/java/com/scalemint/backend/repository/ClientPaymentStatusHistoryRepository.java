package com.scalemint.backend.repository;

import com.scalemint.backend.entity.ClientPaymentStatusHistory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ClientPaymentStatusHistoryRepository extends JpaRepository<ClientPaymentStatusHistory, UUID> {
    List<ClientPaymentStatusHistory> findByPaymentIdOrderByChangedAtAsc(UUID paymentId);
}
