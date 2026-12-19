package com.kdilts.api.coffee;

import java.util.List;

public record PublicMenuResponse(String shopId, String name, List<Category> categories, List<MenuFlavor> flavors) {
    public PublicMenuResponse {
        categories = List.copyOf(categories);
        flavors = List.copyOf(flavors);
    }
    public record Category(String id, String label) {}
    public record MenuFlavor(String id, String name, String category, String status, boolean hasSugarFreeOption) {}
}
