package com.kdilts.api.security;

import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.util.Arrays;
import java.util.Optional;

public enum FeaturePermission {
    COFFEE_SHOP_PREVIEW("coffee-shop.preview");

    private final String identifier;

    FeaturePermission(String identifier) {
        this.identifier = identifier;
    }

    public String identifier() {
        return identifier;
    }

    public SimpleGrantedAuthority authority() {
        return new SimpleGrantedAuthority("PERMISSION_" + identifier);
    }

    public static Optional<FeaturePermission> fromIdentifier(String identifier) {
        return Arrays.stream(values())
                .filter(permission -> permission.identifier.equals(identifier))
                .findFirst();
    }
}
