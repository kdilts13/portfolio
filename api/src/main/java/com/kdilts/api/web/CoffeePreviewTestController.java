package com.kdilts.api.web;

import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

// Temporary local-only integration endpoint. Remove after permission pipeline verification.
@Profile("local")
@RestController
public class CoffeePreviewTestController {
    @GetMapping("/api/coffee-preview-test")
    public Map<String, String> testAccess() {
        return Map.of("message", "Protected coffee shop preview endpoint accessed successfully");
    }
}
