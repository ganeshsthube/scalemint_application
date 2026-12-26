package com.scalemint.backend.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.scalemint.backend.entity.User;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Map;
import java.util.regex.Pattern;

/** Server-side allowlist for the deliberately lead-only client teammate account. */
@Component
@RequiredArgsConstructor
public class ClientTeamMemberAccessFilter extends OncePerRequestFilter {
    private static final String UUID_PATTERN = "[0-9a-fA-F-]{36}";
    private static final Pattern LEAD_READ_OR_CREATE = Pattern.compile("/api/workspaces/" + UUID_PATTERN + "/leads");
    private static final Pattern WORKSPACE_CONTEXT = Pattern.compile("/api/workspaces/" + UUID_PATTERN + "/lead-context");
    private static final Pattern LEAD_CAMPAIGNS = Pattern.compile("/api/workspaces/" + UUID_PATTERN + "/lead-campaigns");
    private static final Pattern LEAD_OWNERS = Pattern.compile("/api/workspaces/" + UUID_PATTERN + "/lead-owners");
    private static final Pattern LEAD_DETAIL = Pattern.compile("/api/workspaces/" + UUID_PATTERN + "/leads/" + UUID_PATTERN);
    private static final Pattern LEAD_STAGE_HISTORY = Pattern.compile("/api/workspaces/" + UUID_PATTERN + "/leads/" + UUID_PATTERN + "/stage-history");
    private static final Pattern LEAD_ATTEMPTS = Pattern.compile("/api/workspaces/" + UUID_PATTERN + "/leads/" + UUID_PATTERN + "/contact-attempts");
    private static final Pattern LEAD_FOLLOWUPS = Pattern.compile("/api/workspaces/" + UUID_PATTERN + "/leads/" + UUID_PATTERN + "/follow-ups");
    private static final Pattern LEAD_BULK_STAGE = Pattern.compile("/api/workspaces/" + UUID_PATTERN + "/leads/bulk-stage");
    private static final Pattern LEAD_IMPORT = Pattern.compile("/api/workspaces/" + UUID_PATTERN + "/leads/import");
    private static final Pattern LEAD_UPDATE = Pattern.compile("/api/leads/" + UUID_PATTERN);
    private static final Pattern LEAD_STAGE = Pattern.compile("/api/leads/" + UUID_PATTERN + "/stage");
    private static final Pattern FOLLOWUP_UPDATE = Pattern.compile("/api/lead-follow-ups/" + UUID_PATTERN);
    private static final Pattern FOLLOWUP_COMPLETE = Pattern.compile("/api/lead-follow-ups/" + UUID_PATTERN + "/complete");

    private final ObjectMapper objectMapper;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof UserPrincipal principal
                && principal.getRole() == User.Role.CLIENT_TEAM_MEMBER && !isAllowed(request.getMethod(), request.getRequestURI())) {
            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            objectMapper.writeValue(response.getWriter(), Map.of("error", "Client team members can access lead management only."));
            return;
        }
        chain.doFilter(request, response);
    }

    private boolean isAllowed(String method, String path) {
        if ("GET".equals(method) && "/api/lead-sources".equals(path)) return true;
        if (WORKSPACE_CONTEXT.matcher(path).matches() && "GET".equals(method)) return true;
        if (LEAD_CAMPAIGNS.matcher(path).matches() && "GET".equals(method)) return true;
        if (LEAD_OWNERS.matcher(path).matches() && "GET".equals(method)) return true;
        if (LEAD_READ_OR_CREATE.matcher(path).matches() && ("GET".equals(method) || "POST".equals(method))) return true;
        if (LEAD_DETAIL.matcher(path).matches() && "GET".equals(method)) return true;
        if (LEAD_STAGE_HISTORY.matcher(path).matches() && "GET".equals(method)) return true;
        if (LEAD_ATTEMPTS.matcher(path).matches() && ("GET".equals(method) || "POST".equals(method))) return true;
        if (LEAD_FOLLOWUPS.matcher(path).matches() && ("GET".equals(method) || "POST".equals(method))) return true;
        if (LEAD_BULK_STAGE.matcher(path).matches() && "PATCH".equals(method)) return true;
        if (LEAD_IMPORT.matcher(path).matches() && "POST".equals(method)) return true;
        if ((LEAD_UPDATE.matcher(path).matches() || LEAD_STAGE.matcher(path).matches()
                || FOLLOWUP_UPDATE.matcher(path).matches()) && "PATCH".equals(method)) return true;
        if (FOLLOWUP_COMPLETE.matcher(path).matches() && "POST".equals(method)) return true;
        if ("GET".equals(method) && "/api/notifications".equals(path)) return true;
        if ("PATCH".equals(method) && ("/api/notifications/read-all".equals(path)
                || path.matches("/api/notifications/" + UUID_PATTERN + "/read"))) return true;
        if ("DELETE".equals(method) && path.matches("/api/notifications/" + UUID_PATTERN)) return true;
        if ("GET".equals(method) && "/api/profile/me".equals(path)) return true;
        return "PATCH".equals(method) && ("/api/profile/me".equals(path) || "/api/profile/me/password".equals(path));
    }
}
