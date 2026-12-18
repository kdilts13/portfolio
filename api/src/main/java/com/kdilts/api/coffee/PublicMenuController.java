package com.kdilts.api.coffee;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.regex.Pattern;

@RestController
public class PublicMenuController {
    private static final Logger log = LoggerFactory.getLogger(PublicMenuController.class);
    private static final Pattern SHOP_ID = Pattern.compile("[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?");
    private final PublicMenuService service;

    public PublicMenuController(PublicMenuService service) {
        this.service = service;
    }

    @GetMapping("/api/coffee/shops/{shopId}/menu")
    public ResponseEntity<?> getMenu(@PathVariable String shopId) {
        if (!SHOP_ID.matcher(shopId).matches()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invalid shop ID"));
        }
        try {
            return service.findMenu(shopId).<ResponseEntity<?>>map(ResponseEntity::ok)
                    .orElseGet(() -> ResponseEntity.status(404).body(Map.of("error", "Shop not found")));
        } catch (Exception e) {
            log.error("Could not load public menu for shop {}", shopId, e);
            return ResponseEntity.internalServerError().body(Map.of("error", "Menu unavailable"));
        }
    }
}
