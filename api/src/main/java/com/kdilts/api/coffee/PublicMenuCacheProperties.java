package com.kdilts.api.coffee;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;

@ConfigurationProperties(prefix = "app.coffee.menu-cache")
public record PublicMenuCacheProperties(Duration successTtl, Duration missingTtl, long maximumSize) {
    public PublicMenuCacheProperties {
        requirePositiveNanos(successTtl, "success-ttl");
        requirePositiveNanos(missingTtl, "missing-ttl");
        if (maximumSize <= 0) throw new IllegalArgumentException("maximum-size must be positive");
    }

    private static void requirePositiveNanos(Duration duration, String name) {
        if (duration == null || duration.isZero() || duration.isNegative()) {
            throw new IllegalArgumentException(name + " must be a positive duration");
        }
        try {
            duration.toNanos();
        } catch (ArithmeticException e) {
            throw new IllegalArgumentException(name + " is too large", e);
        }
    }
}
