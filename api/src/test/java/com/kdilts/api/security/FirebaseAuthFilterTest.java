package com.kdilts.api.security;

import com.google.cloud.firestore.CollectionReference;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseToken;
import com.google.firebase.cloud.FirestoreClient;
import com.google.api.core.ApiFutures;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.Mockito.*;

class FirebaseAuthFilterTest {
    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void assignsFeaturePermissionRegardlessOfApproval() throws Exception {
        assertAuthorities(true, List.of("ROLE_USER", "ROLE_APPROVED", "PERMISSION_coffee-shop.preview"));
        assertAuthorities(false, List.of("ROLE_USER", "PERMISSION_coffee-shop.preview"));
    }

    private void assertAuthorities(boolean approved, List<String> expected) throws Exception {
        DocumentSnapshot snapshot = mock(DocumentSnapshot.class);
        when(snapshot.exists()).thenReturn(true);
        when(snapshot.get("approved")).thenReturn(approved);
        when(snapshot.get("permissions")).thenReturn(List.of("coffee-shop.preview", "unknown", 12));
        runFilter(snapshot, null, expected);
    }

    @Test
    void existingUserWithoutPermissionsRetainsRole() throws Exception {
        DocumentSnapshot snapshot = mock(DocumentSnapshot.class);
        when(snapshot.exists()).thenReturn(true);
        when(snapshot.get("approved")).thenReturn(true);
        runFilter(snapshot, null, List.of("ROLE_USER", "ROLE_APPROVED"));
    }

    @Test
    void newUserStartsWithEmptyPermissions() throws Exception {
        DocumentSnapshot snapshot = mock(DocumentSnapshot.class);
        when(snapshot.exists()).thenReturn(false);
        DocumentReference reference = mock(DocumentReference.class);
        when(reference.set(anyMap())).thenReturn(ApiFutures.immediateFuture(null));
        runFilter(snapshot, reference, List.of("ROLE_USER"));
        @SuppressWarnings("unchecked")
        var captor = org.mockito.ArgumentCaptor.forClass(Map.class);
        verify(reference).set(captor.capture());
        assertEquals(List.of(), captor.getValue().get("permissions"));
        assertEquals(false, captor.getValue().get("approved"));
    }

    private void runFilter(DocumentSnapshot snapshot, DocumentReference suppliedReference,
                           List<String> expected) throws Exception {
        FirebaseAuth auth = mock(FirebaseAuth.class);
        FirebaseToken token = mock(FirebaseToken.class);
        when(token.getUid()).thenReturn("uid");
        when(token.getEmail()).thenReturn("user@example.com");
        when(auth.verifyIdToken("token")).thenReturn(token);

        Firestore db = mock(Firestore.class);
        CollectionReference collection = mock(CollectionReference.class);
        DocumentReference reference = suppliedReference == null ? mock(DocumentReference.class) : suppliedReference;
        when(db.collection("users")).thenReturn(collection);
        when(collection.document("uid")).thenReturn(reference);
        when(reference.get()).thenReturn(ApiFutures.immediateFuture(snapshot));

        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/me");
        request.addHeader("Authorization", "Bearer token");
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = (req, res) -> assertEquals(expected,
                SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream()
                        .map(authority -> authority.getAuthority()).toList());

        try (var firebase = mockStatic(FirebaseAuth.class); var firestore = mockStatic(FirestoreClient.class)) {
            firebase.when(FirebaseAuth::getInstance).thenReturn(auth);
            firestore.when(FirestoreClient::getFirestore).thenReturn(db);
            new FirebaseAuthFilter().doFilter(request, response, chain);
        }
        assertEquals(200, response.getStatus());
        verify(reference).get();
    }
}
