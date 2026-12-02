package com.kdilts.api.security;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class FeaturePermissionsTest {
    @Test
    void recognizesPersistedIdentifierAndAuthority() {
        assertEquals("coffee-shop.preview", FeaturePermission.COFFEE_SHOP_PREVIEW.identifier());
        assertEquals(FeaturePermission.COFFEE_SHOP_PREVIEW,
                FeaturePermission.fromIdentifier("coffee-shop.preview").orElseThrow());
        assertEquals("PERMISSION_coffee-shop.preview",
                FeaturePermission.COFFEE_SHOP_PREVIEW.authority().getAuthority());
        assertTrue(FeaturePermission.fromIdentifier("Coffee-Shop.Preview").isEmpty());
    }

    @Test
    void ignoresMissingMalformedAndUnknownValues() {
        assertEquals(Set.of(), FeaturePermissions.parse(null));
        assertEquals(Set.of(), FeaturePermissions.parse(List.of()));
        assertEquals(Set.of(), FeaturePermissions.parse("coffee-shop.preview"));
        assertEquals(Set.of(), FeaturePermissions.parse(List.of("unknown", 42, "Coffee-Shop.Preview")));
    }

    @Test
    void retainsOnlyRecognizedStringsAndDeduplicates() {
        assertEquals(Set.of(FeaturePermission.COFFEE_SHOP_PREVIEW),
                FeaturePermissions.parse(List.of("unknown", 42, "coffee-shop.preview",
                        "coffee-shop.preview", "COFFEE-SHOP.PREVIEW")));
    }
}
