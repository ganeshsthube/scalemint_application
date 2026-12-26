package com.scalemint.backend.controller;

import com.scalemint.backend.dto.LoginRequest;
import com.scalemint.backend.dto.LoginResponse;
import com.scalemint.backend.dto.RequestPasswordReset;
import com.scalemint.backend.dto.CompletePasswordReset;
import com.scalemint.backend.service.PasswordResetService;
import com.scalemint.backend.security.JwtService;
import com.scalemint.backend.security.UserPrincipal;
import com.scalemint.backend.security.WebhookRateLimiter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final WebhookRateLimiter rateLimiter;
    private final PasswordResetService passwordResetService;

    public record PasswordResetRequestResponse(String message) {}

    @PostMapping("/password-reset/request")
    public PasswordResetRequestResponse requestPasswordReset(@Valid @RequestBody RequestPasswordReset request,
                                                              HttpServletRequest servletRequest) {
        return new PasswordResetRequestResponse(passwordResetService.request(request.email(), servletRequest.getRemoteAddr()));
    }

    @PostMapping("/password-reset/complete")
    public void completePasswordReset(@Valid @RequestBody CompletePasswordReset request) {
        passwordResetService.complete(request.token(), request.newPassword());
    }

    @PostMapping("/login")
    public LoginResponse login(@Valid @RequestBody LoginRequest request, HttpServletRequest servletRequest) {
        if (!rateLimiter.allow("login:" + servletRequest.getRemoteAddr(), 30)) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many sign-in attempts. Try again shortly.");
        }
        Authentication authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(request.getEmail(), request.getPassword()));

        UserPrincipal principal = (UserPrincipal) authentication.getPrincipal();
        String token = jwtService.generateToken(principal);

        return new LoginResponse(
                token,
                principal.getId(),
                principal.getEmail(),
                principal.getRole().name(),
                principal.getRoleName(),
                principal.getWorkspaceId());
    }
}
