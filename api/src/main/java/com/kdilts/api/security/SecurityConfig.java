package com.kdilts.api.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import jakarta.servlet.DispatcherType;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            FirebaseAuthFilter firebaseAuthFilter,
            Environment environment
    ) throws Exception {

        http
            .csrf(csrf -> csrf.disable())
            .cors(Customizer.withDefaults())
            .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> {
                auth.dispatcherTypeMatchers(DispatcherType.ASYNC, DispatcherType.ERROR).permitAll()
                    .requestMatchers("/actuator/health").permitAll()
                    .requestMatchers("/api/me").authenticated()
                    .requestMatchers("/api/ai/**").authenticated();

                // Temporary local integration test matcher. Remove with its controller.
                if (environment.acceptsProfiles(Profiles.of("local"))) {
                    auth.requestMatchers("/api/coffee-preview-test", "/api/coffee-preview-test/**")
                        .hasAuthority(FeaturePermission.COFFEE_SHOP_PREVIEW.authority().getAuthority());
                } else {
                    auth.requestMatchers("/api/coffee-preview-test", "/api/coffee-preview-test/**")
                        .denyAll();
                }

                auth.requestMatchers("/api/**").authenticated()
                    .requestMatchers("/actuator/**").denyAll()
                    .anyRequest().permitAll();
            })
            .addFilterBefore(firebaseAuthFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }
}
