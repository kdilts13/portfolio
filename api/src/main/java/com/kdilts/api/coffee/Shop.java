package com.kdilts.api.coffee;

import java.util.List;
import java.util.regex.Pattern;

public record Shop(String id, String name, List<ShopCategory> categories) {
    static final Pattern ID = Pattern.compile("[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?");

    public Shop {
        categories = List.copyOf(categories);
    }
}
