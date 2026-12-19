package com.kdilts.api.coffee;

public record ManagedFlavor(String id, String name, String category, String status,
                            boolean hasSugarFreeOption, int sortOrder) {
    static ManagedFlavor from(Flavor flavor) {
        return new ManagedFlavor(flavor.id(), flavor.name(), flavor.category(), flavor.status().value(),
                flavor.hasSugarFreeOption(), flavor.sortOrder());
    }
}
