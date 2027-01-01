package com.scalemint.backend.config;

import com.scalemint.backend.security.JwtAuthFilter;
import com.scalemint.backend.security.ClientTeamMemberAccessFilter;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.MediaType;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.net.URI;
import java.util.List;

@Configuration
@EnableMethodSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    private final JwtAuthFilter jwtAuthFilter;
    private final ClientTeamMemberAccessFilter clientTeamMemberAccessFilter;
    private final UserDetailsService userDetailsService;

    @Bean
    public FilterRegistrationBean<ClientTeamMemberAccessFilter> clientTeamMemberFilterRegistration(
            ClientTeamMemberAccessFilter filter) {
        FilterRegistrationBean<ClientTeamMemberAccessFilter> registration = new FilterRegistrationBean<>(filter);
        registration.setEnabled(false); // Run only inside Spring Security, after JWT authentication.
        return registration;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public DaoAuthenticationProvider authenticationProvider() {
        DaoAuthenticationProvider provider = new DaoAuthenticationProvider();
        provider.setUserDetailsService(userDetailsService);
        provider.setPasswordEncoder(passwordEncoder());
        return provider;
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration config) throws Exception {
        return config.getAuthenticationManager();
    }

    // Lets a client's own website (any domain) POST to the lead webhook directly from browser JS.
    // Scoped only to /api/webhooks/** - every other endpoint still requires the SPA's own origin
    // and a JWT, so this doesn't loosen anything else.
    @Bean
    public CorsConfigurationSource corsConfigurationSource(
            @Value("${app.frontend-url:http://localhost:5173}") String frontendUrl) {
        URI frontendUri = URI.create(frontendUrl);
        String frontendOrigin = frontendUri.getScheme() + "://" + frontendUri.getAuthority();

        CorsConfiguration frontendCors = new CorsConfiguration();
        frontendCors.setAllowedOrigins(List.of(frontendOrigin));
        frontendCors.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        frontendCors.setAllowedHeaders(List.of("Authorization", "Content-Type"));
        frontendCors.setExposedHeaders(List.of("X-Refreshed-Token"));

        CorsConfiguration webhookCors = new CorsConfiguration();
        webhookCors.setAllowedOriginPatterns(List.of("*"));
        webhookCors.setAllowedMethods(List.of("POST"));
        webhookCors.setAllowedHeaders(List.of("Content-Type"));

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", frontendCors);
        source.registerCorsConfiguration("/api/webhooks/**", webhookCors);
        return source;
    }

    @Bean
    public SecurityFilterChain filterChain(
            HttpSecurity http, CorsConfigurationSource corsConfigurationSource) throws Exception {
        http
            .csrf(csrf -> csrf.disable())
            .cors(cors -> cors.configurationSource(corsConfigurationSource))
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            // Without this, Spring Security's default entry point returns 403 for a missing/expired
            // token same as it does for a valid-token-wrong-role request, so the frontend (which only
            // auto-redirects to /login on 401) can't tell "not logged in" from "not allowed".
            .exceptionHandling(exceptions -> exceptions.authenticationEntryPoint((request, response, authException) -> {
                response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                response.getWriter().write("{\"error\":\"Unauthorized\"}");
            }))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/api/auth/**", "/api/health", "/api/health/**").permitAll()
                .requestMatchers("/api/public/client-team-invitations/**").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/inquiries").permitAll()
                .requestMatchers("/api/webhooks/**").permitAll()
                // A thrown exception (e.g. ResponseStatusException) makes the servlet container
                // forward internally to /error to render the body - without this, that forward
                // gets re-checked by this same chain, finds no auth, and the entry point above
                // overwrites the real status (429, 500, ...) with a blanket 401.
                .requestMatchers("/error").permitAll()
                .anyRequest().authenticated())
            .authenticationProvider(authenticationProvider())
            .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class)
            .addFilterAfter(clientTeamMemberAccessFilter, JwtAuthFilter.class);
        return http.build();
    }
}
