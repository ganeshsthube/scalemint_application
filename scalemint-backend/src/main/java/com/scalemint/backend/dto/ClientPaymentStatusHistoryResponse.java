package com.scalemint.backend.dto;

import com.scalemint.backend.entity.ClientPayment;
import com.scalemint.backend.entity.ClientPaymentStatusHistory;
import lombok.Getter;

import java.time.LocalDateTime;
import java.util.UUID;

@Getter
public class ClientPaymentStatusHistoryResponse {
    private final UUID id;
    private final ClientPayment.PaymentStatus fromStatus;
    private final ClientPayment.PaymentStatus toStatus;
    private final String reason;
    private final String changedBy;
    private final LocalDateTime changedAt;

    public ClientPaymentStatusHistoryResponse(ClientPaymentStatusHistory history) {
        this.id = history.getId();
        this.fromStatus = history.getFromStatus();
        this.toStatus = history.getToStatus();
        this.reason = history.getReason();
        this.changedBy = history.getChangedBy() == null ? "ScaleMint Admin"
                : history.getChangedBy().getName() != null ? history.getChangedBy().getName() : history.getChangedBy().getEmail();
        this.changedAt = history.getChangedAt();
    }
}
