package com.kdilts.api.security;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

public final class FeaturePermissions {
    private FeaturePermissions() {
    }

    public static Set<FeaturePermission> parse(Object value) {
        Set<FeaturePermission> permissions = new LinkedHashSet<>();
        if (value instanceof List<?> entries) {
            for (Object entry : entries) {
                if (entry instanceof String identifier) {
                    FeaturePermission.fromIdentifier(identifier).ifPresent(permissions::add);
                }
            }
        }
        return permissions;
    }
}
