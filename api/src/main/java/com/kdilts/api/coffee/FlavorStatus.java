package com.kdilts.api.coffee;

public enum FlavorStatus {
    AVAILABLE("available"), UNAVAILABLE("unavailable"), HIDDEN("hidden");

    private final String value;

    FlavorStatus(String value) { this.value = value; }

    public String value() { return value; }

    public static FlavorStatus fromValue(String value) {
        for (FlavorStatus status : values()) {
            if (status.value.equals(value)) return status;
        }
        throw new IllegalArgumentException("Unknown flavor status: " + value);
    }
}
