package com.scalemint.backend.controller;

import com.scalemint.backend.dto.ClientPaymentResponse;
import com.scalemint.backend.dto.ClientPaymentStatusHistoryResponse;
import com.scalemint.backend.dto.ContinueServiceRequest;
import com.scalemint.backend.dto.NextBoundaryResponse;
import com.scalemint.backend.dto.UpdateClientPaymentRequest;
import com.scalemint.backend.dto.UpdatePaymentStatusRequest;
import com.scalemint.backend.dto.ReverseClientPaymentRequest;
import com.scalemint.backend.service.ClientPaymentService;
import com.scalemint.backend.service.PayoutService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class ClientPaymentController {

    private final ClientPaymentService clientPaymentService;
    private final PayoutService payoutService;

    @GetMapping("/api/workspaces/{workspaceId}/client-payments")
    public List<ClientPaymentResponse> listForWorkspace(@PathVariable UUID workspaceId) {
        return clientPaymentService.listForWorkspace(workspaceId);
    }

    @PatchMapping("/api/client-payments/{paymentId}/status")
    public ClientPaymentResponse updateStatus(@PathVariable UUID paymentId, @Valid @RequestBody UpdatePaymentStatusRequest request) {
        return clientPaymentService.markStatus(paymentId, request.getStatus());
    }

    @PostMapping("/api/client-payments/{paymentId}/reverse")
    public ClientPaymentResponse reverse(@PathVariable UUID paymentId,
                                         @Valid @RequestBody ReverseClientPaymentRequest request) {
        return clientPaymentService.reverseReceived(paymentId, request.getReason());
    }

    @GetMapping("/api/client-payments/{paymentId}/history")
    public List<ClientPaymentStatusHistoryResponse> paymentHistory(@PathVariable UUID paymentId) {
        return clientPaymentService.getStatusHistory(paymentId);
    }

    @PostMapping("/api/workspaces/{workspaceId}/client-payments/continue")
    public ClientPaymentResponse continueService(@PathVariable UUID workspaceId, @Valid @RequestBody ContinueServiceRequest request) {
        ClientPaymentResponse payment = clientPaymentService.continueService(workspaceId, request);
        payoutService.generateForWorkspace(workspaceId);
        return payment;
    }

    @PostMapping("/api/workspaces/{workspaceId}/client-payments/end-service")
    public void endService(@PathVariable UUID workspaceId) {
        clientPaymentService.endService(workspaceId);
    }

    @GetMapping("/api/workspaces/{workspaceId}/client-payments/next-boundary")
    public NextBoundaryResponse getNextBoundary(@PathVariable UUID workspaceId) {
        return new NextBoundaryResponse(clientPaymentService.getNextBoundary(workspaceId));
    }

    @PatchMapping("/api/client-payments/{paymentId}")
    public ClientPaymentResponse update(@PathVariable UUID paymentId, @Valid @RequestBody UpdateClientPaymentRequest request) {
        return clientPaymentService.update(paymentId, request);
    }

    @DeleteMapping("/api/client-payments/{paymentId}")
    public void cancel(@PathVariable UUID paymentId) {
        clientPaymentService.cancel(paymentId);
    }
}
