package com.kdilts.api.security;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

// Test-only endpoint and narrow chain exercising the production Firebase filter and permission model.
@TestConfiguration
public class FeaturePermissionSecurityFixture {
    public static final String PATH = "/api/feature-permission-fixture";

    @Bean
    @Order(0)
    SecurityFilterChain featurePermissionTestChain(HttpSecurity http, FirebaseAuthFilter filter) throws Exception {
        return http
                .securityMatcher(PATH)
                .csrf(csrf -> csrf.disable())
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth.anyRequest()
                        .hasAuthority(FeaturePermission.COFFEE_SHOP_PREVIEW.authority().getAuthority()))
                .addFilterBefore(filter, UsernamePasswordAuthenticationFilter.class)
                .build();
    }

    @RestController
    static class FeaturePermissionTestController {
        @GetMapping(PATH)
        Map<String, String> get() {
            return Map.of("message", "Feature permission fixture accessed");
        }
    }
}
