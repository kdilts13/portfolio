package com.kdilts.api.security;

import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseAuthException;
import com.google.firebase.auth.FirebaseToken;
import com.google.firebase.cloud.FirestoreClient;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Component
public class FirebaseAuthFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(FirebaseAuthFilter.class);

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();

        return path.equals("/")
            || path.equals("/actuator/health")
            || path.startsWith("/error")
            || PublicMenuRequestMatcher.GET_MENU.matches(request);
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        String path = request.getRequestURI();

        // Prefer the forwarded Firebase token header (used when Cloud Run auth occupies Authorization)
        String authHeader = request.getHeader("X-Firebase-Authorization");
        if (authHeader == null || authHeader.isBlank()) {
            authHeader = request.getHeader(HttpHeaders.AUTHORIZATION);
        }

        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            log.warn("Missing or invalid Firebase auth token header on {}", path);
            response.sendError(HttpServletResponse.SC_UNAUTHORIZED);
            return;
        }

        String idToken = authHeader.substring("Bearer ".length());

        try {
            FirebaseToken decoded = FirebaseAuth.getInstance().verifyIdToken(idToken);
            String uid = decoded.getUid();
            String email = decoded.getEmail();

            if (uid == null || uid.isBlank() || uid.contains("/") || uid.equals(".") || uid.equals("..")) {
                response.sendError(HttpServletResponse.SC_UNAUTHORIZED);
                return;
            }

            // --- Fetch or create user doc in Firestore ---
            Firestore db = FirestoreClient.getFirestore();
            DocumentReference userRef = db.collection("users").document(uid);
            DocumentSnapshot snap = userRef.get().get();  // blocking but fine for now

            boolean approved = false;
            var featurePermissions = java.util.Set.<FeaturePermission>of();

            if (!snap.exists()) {
                // New user: create a pending record
                Map<String, Object> data = Map.of(
                    "email", email,
                    "approved", false,
                    "permissions", List.of(),
                    "createdAt", Timestamp.now(),
                    "updatedAt", Timestamp.now()
                );
                userRef.set(data).get();
                log.info("Created pending user record for uid={}", uid);
            } else {
                Object value = snap.get("approved");
                if (value instanceof Boolean b) {
                    approved = b;
                }
                featurePermissions = FeaturePermissions.parse(snap.get("permissions"));
            }

            // --- Build authorities ---
            List<SimpleGrantedAuthority> authorities = new ArrayList<>();
            authorities.add(new SimpleGrantedAuthority("ROLE_USER"));
            if (approved) {
                authorities.add(new SimpleGrantedAuthority("ROLE_APPROVED"));
            }
            featurePermissions.stream().map(FeaturePermission::authority).forEach(authorities::add);
            if (snap.exists() && snap.get("coffeeShops") instanceof Map<?, ?> memberships) {
                memberships.forEach((shop, role) -> {
                    if (shop instanceof String id && "editor".equals(role)) {
                        authorities.add(coffeeEditor(id));
                    }
                });
            }

            var authentication = new UsernamePasswordAuthenticationToken(
                    decoded, // principal
                    null,    // credentials
                    authorities
            );
            SecurityContextHolder.getContext().setAuthentication(authentication);

            // Attach attributes for controllers
            request.setAttribute("firebaseUid", uid);
            request.setAttribute("firebaseApproved", approved);
            request.setAttribute("firebaseEmail", email);

            if (!approved) {
                log.warn("User uid={} is not approved", uid);
            }

            filterChain.doFilter(request, response);
        } catch (FirebaseAuthException e) {
            log.warn("Firebase token verification failed on {}", path);
            response.sendError(HttpServletResponse.SC_UNAUTHORIZED);
        } catch (Exception e) {
            log.error("Unexpected error in FirebaseAuthFilter on {}", path, e);
            response.sendError(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
        }
    }

    public static SimpleGrantedAuthority coffeeEditor(String shopId) {
        return new SimpleGrantedAuthority("COFFEE_EDITOR_" + shopId);
    }
}
