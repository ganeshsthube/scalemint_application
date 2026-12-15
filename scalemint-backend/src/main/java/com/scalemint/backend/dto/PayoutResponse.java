package com.scalemint.backend.dto;

import com.scalemint.backend.entity.BusinessWorkspace;
import com.scalemint.backend.entity.Payout;
import lombok.Getter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

@Getter
public class PayoutResponse {
    private final UUID id;
    private final UUID workspaceId;
    private final String workspaceName;
    private final UUID employeeId;
    private final String employeeName;
    private final String role;
    private final String roleName;
    private final Integer serviceMonthNumber;
    private final BigDecimal amount;
    private final Payout.PayoutComponent component;
    private final BusinessWorkspace.Currency currency;
    private final LocalDate dueDate;
    private final Payout.PayoutStatus status;
    private final LocalDateTime paidAt;

    public PayoutResponse(Payout payout) {
        this.id = payout.getId();
        this.workspaceId = payout.getWorkspace().getId();
        this.workspaceName = payout.getWorkspace().getBusinessName();
        this.employeeId = payout.getEmployee().getId();
        this.employeeName = payout.getEmployee().getName() != null
                ? payout.getEmployee().getName()
                : payout.getEmployee().getEmail();
        this.role = payout.getRole();
        this.roleName = payout.getRoleName() == null ? payout.getRole().replace('_', ' ') : payout.getRoleName();
        this.serviceMonthNumber = payout.getServiceMonthNumber();
        this.amount = payout.getAmount();
        this.component = payout.getComponent() != null ? payout.getComponent() : Payout.PayoutComponent.CONFIGURED;
        this.currency = payout.getCurrency() != null ? payout.getCurrency() : payout.getWorkspace().getCurrency();
        this.dueDate = payout.getDueDate();
        this.status = payout.getStatus();
        this.paidAt = payout.getPaidAt();
    }
}
