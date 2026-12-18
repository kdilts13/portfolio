package com.kdilts.api;

import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.context.annotation.Import;
import com.kdilts.api.security.FeaturePermissionSecurityFixture;
import com.google.api.core.ApiFutures;
import com.google.cloud.firestore.CollectionReference;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseAuthException;
import com.google.firebase.auth.FirebaseToken;
import com.google.firebase.cloud.FirestoreClient;
import java.util.List;
import java.util.Map;
import com.kdilts.api.coffee.*;
import java.util.concurrent.atomic.AtomicReference;
import static org.mockito.Mockito.*;
import com.google.cloud.firestore.Firestore;
import com.kdilts.api.config.FirebaseAdminConfig;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "spring.main.allow-bean-definition-overriding=true")
@AutoConfigureMockMvc  // full context + real security filter chain
@Import(FeaturePermissionSecurityFixture.class)
class SecurityIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @org.springframework.boot.test.mock.mockito.MockBean
    private com.kdilts.api.coffee.CoffeeShopRepository coffeeShopRepository;

    // This replaces the real FirebaseAdminConfig with a Mockito mock for this test context.
    @TestConfiguration
    static class OverrideConfig {

        @Bean
        FirebaseAdminConfig firebaseAdminConfig() {
            // Prevents ADC/Firebase init from running in tests
            return Mockito.mock(FirebaseAdminConfig.class);
        }

        @Bean
        Firestore firestore() {
            // Prevents FirestoreOptions.getDefaultInstance() from running in tests
            return Mockito.mock(Firestore.class);
        }
    }

    @Test
    void meEndpointRequiresAuth() throws Exception {
        mockMvc.perform(get("/api/me"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void onlyExactMenuGetIsPublicAndDoesNotAuthenticate() throws Exception {
        when(coffeeShopRepository.findShop("demo")).thenReturn(java.util.Optional.of(
                new com.kdilts.api.coffee.Shop("demo", "Coffee Shop", List.of())));
        when(coffeeShopRepository.findFlavors("demo")).thenReturn(List.of());
        try (var firebase = mockStatic(FirebaseAuth.class); var firestore = mockStatic(FirestoreClient.class)) {
            mockMvc.perform(get("/api/coffee/shops/demo/menu")).andExpect(status().isOk())
                    .andExpect(jsonPath("$.flavors").isEmpty());
            mockMvc.perform(get("/api/coffee/shops/demo/menu").queryParam("view", "public"))
                    .andExpect(status().isOk());
            mockMvc.perform(get("/api/coffee/shops/Bad_ID/menu")).andExpect(status().isBadRequest());
            mockMvc.perform(post("/api/coffee/shops/demo/menu")).andExpect(status().isUnauthorized());
            mockMvc.perform(put("/api/coffee/shops/demo/menu")).andExpect(status().isUnauthorized());
            mockMvc.perform(patch("/api/coffee/shops/demo/menu")).andExpect(status().isUnauthorized());
            mockMvc.perform(delete("/api/coffee/shops/demo/menu")).andExpect(status().isUnauthorized());
            mockMvc.perform(get("/api/coffee/shops/demo/menu/extra")).andExpect(status().isUnauthorized());
            mockMvc.perform(get("/api/coffee/shops/demo/manage")).andExpect(status().isUnauthorized());
            mockMvc.perform(get("/api/me")).andExpect(status().isUnauthorized());
            firebase.verifyNoInteractions();
            firestore.verifyNoInteractions();
        }
        verify(coffeeShopRepository, times(1)).findShop("demo");
        verify(coffeeShopRepository, times(1)).findFlavors("demo");
    }

    @Test
    void protectedEndpointRequiresValidAuthentication() throws Exception {
        mockMvc.perform(get(FeaturePermissionSecurityFixture.PATH)).andExpect(status().isUnauthorized());
        FirebaseAuth auth = mock(FirebaseAuth.class);
        when(auth.verifyIdToken("invalid")).thenThrow(mock(FirebaseAuthException.class));
        try (var firebase = mockStatic(FirebaseAuth.class)) {
            firebase.when(FirebaseAuth::getInstance).thenReturn(auth);
            mockMvc.perform(get(FeaturePermissionSecurityFixture.PATH)
                    .header("Authorization", "Bearer invalid")).andExpect(status().isUnauthorized());
        }
    }

    @Test
    void protectedEndpointEnforcesPermissionIndependentlyOfApproval() throws Exception {
        AtomicReference<DocumentSnapshot> current = new AtomicReference<>();
        FirebaseAuth auth = mock(FirebaseAuth.class);
        FirebaseToken token = mock(FirebaseToken.class);
        when(token.getUid()).thenReturn("user-1");
        when(token.getEmail()).thenReturn("user@example.com");
        when(auth.verifyIdToken("valid")).thenReturn(token);

        Firestore db = mock(Firestore.class);
        CollectionReference collection = mock(CollectionReference.class);
        DocumentReference reference = mock(DocumentReference.class);
        when(db.collection("users")).thenReturn(collection);
        when(collection.document("user-1")).thenReturn(reference);
        when(reference.get()).thenAnswer(invocation -> ApiFutures.immediateFuture(current.get()));

        try (var firebase = mockStatic(FirebaseAuth.class); var firestore = mockStatic(FirestoreClient.class)) {
            firebase.when(FirebaseAuth::getInstance).thenReturn(auth);
            firestore.when(FirestoreClient::getFirestore).thenReturn(db);

            current.set(snapshot(false, List.of()));
            protectedRequest().andExpect(status().isForbidden());
            current.set(snapshot(true, List.of()));
            protectedRequest().andExpect(status().isForbidden());
            current.set(snapshot(true, List.of("unknown", "Coffee-Shop.Preview", "coffee-shop.preview.extra")));
            protectedRequest().andExpect(status().isForbidden());

            current.set(snapshot(false, List.of("coffee-shop.preview")));
            protectedRequest().andExpect(status().isOk())
                    .andExpect(jsonPath("$.message").value("Feature permission fixture accessed"));
            current.set(snapshot(true, List.of("coffee-shop.preview")));
            protectedRequest().andExpect(status().isOk());

            // The same ID token immediately reflects revocation and assignment.
            current.set(snapshot(false, List.of()));
            protectedRequest().andExpect(status().isForbidden());
            current.set(snapshot(false, List.of("coffee-shop.preview")));
            protectedRequest().andExpect(status().isOk());

            mockMvc.perform(get("/api/me").header("Authorization", "Bearer valid"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.permissions[0]").value("coffee-shop.preview"));
        }
        verify(reference, times(8)).get();
    }

    @Test
    void managementRequiresExactEditorMembershipFromVerifiedUserOnEveryRequest() throws Exception {
        String path = "/api/coffee/shops/demo/manage";
        String flavor = "/flavors/vanilla";
        String create = "/flavors/f2dc62dc-3fb8-4d68-966b-f616ae2c015d";
        String changes = "{\"status\":\"hidden\"}";
        mockMvc.perform(get(path)).andExpect(status().isUnauthorized());
        mockMvc.perform(patch(path + flavor).contentType("application/json").content(changes))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put(path + create)).andExpect(status().isUnauthorized());

        FirebaseAuth auth = mock(FirebaseAuth.class);
        FirebaseToken token = mock(FirebaseToken.class);
        when(token.getUid()).thenReturn("staff");
        when(auth.verifyIdToken("valid")).thenReturn(token);
        Firestore db = mock(Firestore.class, RETURNS_DEEP_STUBS);
        DocumentSnapshot user = snapshot(true, List.of("coffee-shop.preview"));
        when(db.collection("users").document("staff").get()).thenReturn(ApiFutures.immediateFuture(user));
        String header = "X-Firebase-Authorization";
        String bearer = "Bearer valid";
        try (var firebase = mockStatic(FirebaseAuth.class); var firestore = mockStatic(FirestoreClient.class)) {
            firebase.when(FirebaseAuth::getInstance).thenReturn(auth);
            firestore.when(FirestoreClient::getFirestore).thenReturn(db);
            mockMvc.perform(get(path).header(header, bearer).header("firebaseUid", "manager"))
                    .andExpect(status().isForbidden());
            when(user.get("coffeeShops")).thenReturn(Map.of("demo", "editor", "other", true));
            String other = "/api/coffee/shops/other/manage";
            mockMvc.perform(get(other).header(header, bearer)).andExpect(status().isForbidden());
            mockMvc.perform(patch(other + flavor).header(header, bearer).contentType("application/json").content(changes))
                    .andExpect(status().isForbidden());
            mockMvc.perform(put(other + create).header(header, bearer).contentType("application/json").content("{}"))
                    .andExpect(status().isForbidden());
            verifyNoInteractions(coffeeShopRepository);

            when(user.get("approved")).thenReturn(false);
            when(user.get("permissions")).thenReturn(List.of());
            when(coffeeShopRepository.findShop("demo")).thenReturn(java.util.Optional.of(
                    new Shop("demo", "Shop", List.of(new ShopCategory("classic", "Classic")))));
            when(coffeeShopRepository.findFlavors("demo")).thenReturn(List.of(
                    new Flavor("vanilla", "Vanilla", "classic", FlavorStatus.HIDDEN, true, 0, null, null)));
            mockMvc.perform(get(path).header(header, bearer)).andExpect(status().isOk())
                    .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")))
                    .andExpect(jsonPath("$.flavors[0].status").value("hidden"))
                    .andExpect(jsonPath("$.flavors[0].createdAt").doesNotExist());
            mockMvc.perform(patch(path + flavor).header(header, bearer).contentType("application/json")
                    .content("{\"shopId\":\"other\",\"status\":\"hidden\"}")).andExpect(status().isBadRequest());
            mockMvc.perform(get(path.replace("demo", "Bad_ID")).header(header, bearer)).andExpect(status().isBadRequest());
            when(coffeeShopRepository.findShop("demo")).thenReturn(java.util.Optional.empty())
                    .thenThrow(new IllegalStateException("private details"));
            mockMvc.perform(get(path).header(header, bearer)).andExpect(status().isNotFound());
            mockMvc.perform(get(path).header(header, bearer)).andExpect(status().isInternalServerError())
                    .andExpect(jsonPath("$.error").value("Menu unavailable"));
            when(user.get("coffeeShops")).thenReturn(Map.of());
            mockMvc.perform(patch(path + flavor).header(header, bearer).contentType("application/json").content(changes))
                    .andExpect(status().isForbidden());
        }
    }

    private org.springframework.test.web.servlet.ResultActions protectedRequest() throws Exception {
        return mockMvc.perform(get(FeaturePermissionSecurityFixture.PATH).header("Authorization", "Bearer valid"));
    }

    private DocumentSnapshot snapshot(boolean approved, List<?> permissions) {
        DocumentSnapshot snapshot = mock(DocumentSnapshot.class);
        when(snapshot.exists()).thenReturn(true);
        when(snapshot.get("approved")).thenReturn(approved);
        when(snapshot.get("permissions")).thenReturn(permissions);
        return snapshot;
    }
}
