package com.scalemint.backend.dto;

import com.scalemint.backend.entity.BusinessWorkspace;
import lombok.Getter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

@Getter
public class WorkspaceResponse {
    private final UUID id;
    private final String businessName;
    private final String country;
    private final String timeZone;
    private final String industry;
    private final String contactName;
    private final String contactEmail;
    private final String contactPhone;
    private final String source;
    private final BusinessWorkspace.LifecycleStage lifecycleStage;
    private final UUID salesCloserId;
    private final BigDecimal monthlyFee;
    private final BusinessWorkspace.Currency currency;
    private final LocalDate trialStartDate;
    private final LocalDate paidServiceStartDate;
    private final LocalDateTime createdAt;
    private final ServiceStatus serviceStatus;

    public WorkspaceResponse(BusinessWorkspace workspace, ServiceStatus serviceStatus) {
        this.id = workspace.getId();
        this.businessName = workspace.getBusinessName();
        this.country = workspace.getCountry();
        this.timeZone = workspace.getTimeZone();
        this.industry = workspace.getIndustry();
        this.contactName = workspace.getContactName();
        this.contactEmail = workspace.getContactEmail();
        this.contactPhone = workspace.getContactPhone();
        this.source = workspace.getSource();
        this.lifecycleStage = workspace.getLifecycleStage();
        this.salesCloserId = workspace.getSalesCloser() != null ? workspace.getSalesCloser().getId() : null;
        this.monthlyFee = workspace.getMonthlyFee();
        this.currency = workspace.getCurrency();
        this.trialStartDate = workspace.getTrialStartDate();
        this.paidServiceStartDate = workspace.getPaidServiceStartDate();
        this.createdAt = workspace.getCreatedAt();
        this.serviceStatus = serviceStatus;
    }

    // Separate from lifecycleStage (the sales-pipeline stage) - this is specifically "is paid
    // service actually running right now," derived from pauses + whether month 1 has been paid.
    public enum ServiceStatus {
        IN_PROGRESS, TRIAL_REVIEW, SCHEDULED, AWAITING_PAYMENT, PAYMENT_OVERDUE, ACTIVE, PAUSED, DECLINED, ENDED
    }
}
