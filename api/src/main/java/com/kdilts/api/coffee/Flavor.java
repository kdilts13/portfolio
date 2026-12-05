package com.kdilts.api.coffee;

import com.google.cloud.Timestamp;

public record Flavor(String id, String name, String category, FlavorStatus status,
                     boolean hasSugarFreeOption, int sortOrder, Timestamp createdAt,
                     Timestamp updatedAt) {}
