package com.scalemint.backend.controller;

import com.scalemint.backend.dto.LeadResponse;
import com.scalemint.backend.dto.WebhookLeadRequest;
import com.scalemint.backend.security.WebhookRateLimiter;
import com.scalemint.backend.service.LeadService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.regex.Pattern;

// Public, unauthenticated by design - this is what a client's own website form POSTs to the
// moment a visitor submits, so the lead lands in ScaleMint in real time. Scoped only by the
// per-workspace key in the URL (see SecurityConfig: /api/webhooks/** is permitAll).
@RestController
@RequiredArgsConstructor
public class PublicLeadWebhookController {
    private static final Pattern WORKSPACE_KEY = Pattern.compile("[a-f0-9]{64}");

    private final LeadService leadService;
    private final WebhookRateLimiter rateLimiter;

    @PostMapping("/api/webhooks/leads/{workspaceKey}")
    @ResponseStatus(HttpStatus.CREATED)
    public LeadResponse receiveLead(@PathVariable String workspaceKey, @Valid @RequestBody WebhookLeadRequest request) {
        if (!WORKSPACE_KEY.matcher(workspaceKey).matches()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Invalid webhook key");
        }
        if (!rateLimiter.allow("lead-webhook:" + workspaceKey)) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many requests - please slow down");
        }
        return leadService.createFromWebhook(workspaceKey, request);
    }
}
