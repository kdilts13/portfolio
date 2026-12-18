package com.kdilts.api.coffee;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

// Null means omitted on PATCH. Explicit JSON null and type coercions are rejected.
record FlavorEdit(String name, String category, FlavorStatus status, Boolean hasSugarFreeOption) {
    private static final Set<String> FIELDS = Set.of("name", "category", "status", "hasSugarFreeOption");
    private static final Pattern ID = Pattern.compile("[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}");
    private static final Pattern NEW_ID = Pattern.compile("[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}");

    static FlavorEdit parse(String id, JsonNode body, boolean create) {
        if (!(create ? NEW_ID : ID).matcher(id).matches() || !body.isObject() || body.isEmpty()
                || (create && body.size() != FIELDS.size())) throw MenuProblem.invalid();
        body.fieldNames().forEachRemaining(key -> {
            if (!FIELDS.contains(key)) throw MenuProblem.invalid();
        });

        String name = text(body, "name");
        if (name != null) {
            if (name.length() > 80 || name.codePoints().anyMatch(Character::isISOControl)
                    || name.codePoints().allMatch(c -> Character.isWhitespace(c) || Character.isSpaceChar(c))) {
                throw MenuProblem.invalid();
            }
            name = name.strip();
        }
        String category = text(body, "category");
        if (category != null && !ID.matcher(category).matches()) throw MenuProblem.invalid();
        String status = text(body, "status");
        JsonNode sugar = body.get("hasSugarFreeOption");
        if (sugar != null && !sugar.isBoolean()) throw MenuProblem.invalid();
        try {
            return new FlavorEdit(name, category, status == null ? null : FlavorStatus.fromValue(status),
                    sugar == null ? null : sugar.booleanValue());
        } catch (IllegalArgumentException e) {
            throw MenuProblem.invalid();
        }
    }

    private static String text(JsonNode body, String key) {
        if (!body.has(key)) return null;
        if (!body.get(key).isTextual()) throw MenuProblem.invalid();
        return body.get(key).textValue();
    }

    Map<String, Object> changes() {
        Map<String, Object> fields = new HashMap<>();
        if (name != null) fields.put("name", name);
        if (category != null) fields.put("category", category);
        if (status != null) fields.put("status", status.value());
        if (hasSugarFreeOption != null) fields.put("hasSugarFreeOption", hasSugarFreeOption);
        return fields;
    }

    ManagedFlavor apply(String id, ManagedFlavor current, int order, Shop shop) {
        String target = category != null ? category : current.category();
        if (shop.categories().stream().noneMatch(c -> c.id().equals(target))) throw MenuProblem.invalid();
        return new ManagedFlavor(id, name != null ? name : current.name(), target,
                status != null ? status.value() : current.status(),
                hasSugarFreeOption != null ? hasSugarFreeOption : current.hasSugarFreeOption(), order);
    }
}
