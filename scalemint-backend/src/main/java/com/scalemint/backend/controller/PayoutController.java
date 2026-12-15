package com.scalemint.backend.controller;

import com.scalemint.backend.dto.PayoutResponse;
import com.scalemint.backend.dto.UpdatePayoutAmountRequest;
import com.scalemint.backend.dto.UpdatePayoutStatusRequest;
import com.scalemint.backend.service.PayoutService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
public class PayoutController {

    private final PayoutService payoutService;

    @GetMapping("/api/payouts")
    @PreAuthorize("hasRole('ADMIN')")
    public List<PayoutResponse> listAll() {
        return payoutService.listAll();
    }

    @GetMapping("/api/workspaces/{workspaceId}/payouts")
    @PreAuthorize("hasRole('ADMIN')")
    public List<PayoutResponse> listForWorkspace(@PathVariable UUID workspaceId) {
        return payoutService.listForWorkspace(workspaceId);
    }

    // Admins can view any employee's payouts; an employee can view their own.
    @GetMapping("/api/employees/{employeeId}/payouts")
    public List<PayoutResponse> listForEmployee(@PathVariable UUID employeeId) {
        return payoutService.listForEmployee(employeeId);
    }

    @PatchMapping("/api/payouts/{payoutId}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public PayoutResponse updateStatus(@PathVariable UUID payoutId, @Valid @RequestBody UpdatePayoutStatusRequest request) {
        return payoutService.markStatus(payoutId, request.getStatus());
    }

    @PatchMapping("/api/payouts/{payoutId}/amount")
    @PreAuthorize("hasRole('ADMIN')")
    public PayoutResponse updateAmount(@PathVariable UUID payoutId, @Valid @RequestBody UpdatePayoutAmountRequest request) {
        return payoutService.updateAmount(payoutId, request.getAmount());
    }

    @DeleteMapping("/api/payouts/{payoutId}")
    @PreAuthorize("hasRole('ADMIN')")
    public void cancel(@PathVariable UUID payoutId) {
        payoutService.cancel(payoutId);
    }
}
