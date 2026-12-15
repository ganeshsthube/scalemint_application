package com.scalemint.backend.dto;

import com.scalemint.backend.entity.ClientPayment;
import lombok.Getter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

@Getter
public class ClientPaymentResponse {
    private final UUID id;
    private final UUID workspaceId;
    private final Integer monthNumber;
    private final BigDecimal amount;
    private final LocalDate dueDate;
    private final ClientPayment.PaymentStatus status;
    private final LocalDateTime receivedAt;

    public ClientPaymentResponse(ClientPayment payment) {
        this.id = payment.getId();
        this.workspaceId = payment.getWorkspace().getId();
        this.monthNumber = payment.getMonthNumber();
        this.amount = payment.getAmount();
        this.dueDate = payment.getDueDate();
        this.status = payment.getStatus();
        this.receivedAt = payment.getReceivedAt();
    }
}
