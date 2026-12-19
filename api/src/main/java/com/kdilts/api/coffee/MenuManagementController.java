package com.kdilts.api.coffee;

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/coffee/shops/{shopId}/manage")
class MenuManagementController {
    private static final Logger log = LoggerFactory.getLogger(MenuManagementController.class);
    private final MenuManagementService service;

    MenuManagementController(MenuManagementService service) {
        this.service = service;
    }

    @GetMapping
    MenuManagementService.Menu load(Authentication user, @PathVariable String shopId) {
        return service.load(user, shopId);
    }

    @PatchMapping("/flavors/{id}")
    ManagedFlavor update(Authentication user, @PathVariable String shopId, @PathVariable String id,
                         @RequestBody JsonNode body) {
        return service.save(user, shopId, id, body, false);
    }

    @PutMapping("/flavors/{id}")
    ManagedFlavor create(Authentication user, @PathVariable String shopId, @PathVariable String id,
                         @RequestBody JsonNode body) {
        return service.save(user, shopId, id, body, true);
    }

    @ExceptionHandler(MenuProblem.class)
    ResponseEntity<?> rejected(MenuProblem problem) {
        return ResponseEntity.status(problem.status).body(Map.of("error", problem.getMessage()));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<?> unreadable() {
        return rejected(MenuProblem.invalid());
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<?> unavailable(Exception error) {
        log.error("Menu management failed ({})", error.getClass().getSimpleName());
        return ResponseEntity.internalServerError().body(Map.of("error", "Menu unavailable"));
    }
}
