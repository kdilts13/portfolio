package com.kdilts.api.web;

import com.kdilts.api.security.FeaturePermission;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

record MeResponse(
    String uid,
    String email,
    boolean approved,
    List<String> permissions
) {}

@RestController
@RequestMapping("/api")
public class ApiController {
    @GetMapping("/me")
    public ResponseEntity<MeResponse> me(HttpServletRequest request) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) {
            return ResponseEntity.status(401).build();
        }

        String uid = (String) request.getAttribute("firebaseUid");
        String email = (String) request.getAttribute("firebaseEmail");
        Boolean approved = (Boolean) request.getAttribute("firebaseApproved");
        if (approved == null) {
            approved = false;
        }

        Set<String> authorities = auth.getAuthorities().stream()
                .map(authority -> authority.getAuthority())
                .collect(Collectors.toSet());
        List<String> permissions = Arrays.stream(FeaturePermission.values())
                .filter(permission -> authorities.contains(permission.authority().getAuthority()))
                .map(FeaturePermission::identifier)
                .sorted(Comparator.naturalOrder())
                .toList();

        return ResponseEntity.ok(new MeResponse(uid, email, approved, permissions));
    }
}
