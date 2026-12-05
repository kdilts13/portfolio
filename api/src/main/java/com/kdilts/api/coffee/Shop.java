package com.kdilts.api.coffee;

import java.util.List;

public record Shop(String id, String name, List<ShopCategory> categories) {
    public Shop {
        categories = List.copyOf(categories);
    }
}
