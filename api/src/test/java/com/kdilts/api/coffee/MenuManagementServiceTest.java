package com.kdilts.api.coffee;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.api.core.ApiFutures;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.*;
import com.kdilts.api.security.FirebaseAuthFilter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class MenuManagementServiceTest {
    private static final String ID = "f2dc62dc-3fb8-4d68-966b-f616ae2c015d";
    private static final String FULL = """
            {"name":" Vanilla ", "category":"classic", "status":"hidden", "hasSugarFreeOption":false}
            """;
    private final ObjectMapper json = new ObjectMapper();
    private final Firestore db = mock(Firestore.class);
    private final Transaction tx = mock(Transaction.class);
    private final PublicMenuService cache = mock(PublicMenuService.class);
    private final MenuManagementService service = new MenuManagementService(mock(CoffeeShopRepository.class),
            new FirestoreFlavorWriter(db), cache);
    private final UsernamePasswordAuthenticationToken editor = new UsernamePasswordAuthenticationToken(
            "staff", null, List.of(FirebaseAuthFilter.coffeeEditor("demo")));
    private final DocumentSnapshot shop = mock(DocumentSnapshot.class);
    private final DocumentSnapshot flavor = mock(DocumentSnapshot.class);
    private final DocumentReference ref = mock(DocumentReference.class);
    private final CollectionReference flavors = mock(CollectionReference.class);

    @BeforeEach
    void setup() {
        var shops = mock(CollectionReference.class);
        var shopRef = mock(DocumentReference.class);
        when(db.collection("shops")).thenReturn(shops);
        when(shops.document("demo")).thenReturn(shopRef);
        when(shopRef.collection("flavors")).thenReturn(flavors);
        when(flavors.document(ID)).thenReturn(ref);
        when(tx.get(shopRef)).thenReturn(ApiFutures.immediateFuture(shop));
        when(tx.get(ref)).thenReturn(ApiFutures.immediateFuture(flavor));
        when(shop.exists()).thenReturn(true);
        when(shop.getData()).thenReturn(Map.of("name", "Shop", "categories", List.of(
                Map.of("id", "classic", "label", "Classic"))));
        when(flavor.exists()).thenReturn(true);
        when(flavor.getId()).thenReturn(ID);
        when(flavor.getData()).thenReturn(Map.of("name", "Vanilla", "category", "classic",
                "status", "available", "hasSugarFreeOption", true, "sortOrder", 4L, "extra", 1,
                "createdAt", Timestamp.now(), "updatedAt", Timestamp.now()));
        when(db.runTransaction(any())).thenAnswer(call -> {
            Transaction.Function<ManagedFlavor> work = call.getArgument(0);
            try {
                var result = work.updateCallback(tx);
                verifyNoInteractions(cache);
                return ApiFutures.immediateFuture(result);
            } catch (Exception error) {
                return ApiFutures.immediateFailedFuture(error);
            }
        });
    }

    @Test
    void patchUpdatesOnlyChangedFieldsAndTimestampThenInvalidatesOneShop() throws Exception {
        var saved = service.save(editor, "demo", ID, json.readTree("{\"status\":\"hidden\"}"), false);
        assertEquals(new ManagedFlavor(ID, "Vanilla", "classic", "hidden", true, 4), saved);
        verify(tx).update(ref, Map.of("status", "hidden", "updatedAt", FieldValue.serverTimestamp()));
        verify(cache).invalidateMenu("demo");
        verifyNoMoreInteractions(cache);
    }

    @Test
    void createAppendsWithBothServerTimestamps() throws Exception {
        when(flavor.exists()).thenReturn(false);
        Query query = mock(Query.class);
        QuerySnapshot snapshot = mock(QuerySnapshot.class);
        QueryDocumentSnapshot last = mock(QueryDocumentSnapshot.class);
        when(flavors.orderBy("sortOrder", Query.Direction.DESCENDING)).thenReturn(query);
        when(query.limit(1)).thenReturn(query);
        when(tx.get(query)).thenReturn(ApiFutures.immediateFuture(snapshot));
        when(snapshot.getDocuments()).thenReturn(List.of(last));
        when(last.getLong("sortOrder")).thenReturn(8L);
        assertEquals(9, service.save(editor, "demo", ID, json.readTree(FULL), true).sortOrder());
        verify(tx).create(ref, Map.of("name", "Vanilla", "category", "classic", "status", "hidden",
                "hasSugarFreeOption", false, "sortOrder", 9, "createdAt", FieldValue.serverTimestamp(),
                "updatedAt", FieldValue.serverTimestamp()));
        verify(cache).invalidateMenu("demo");
    }

    @Test
    void createRetriesNeverOverwrite() throws Exception {
        rejected(FULL, true, 409);
        var same = FULL.replace("hidden", "available").replace("false", "true");
        assertEquals(4, service.save(editor, "demo", ID, json.readTree(same), true).sortOrder());
        verify(tx, never()).create(any(), any());
        verify(tx, never()).update(any(), anyMap());
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "[]", "{\"name\":true}", "{\"name\":\" \"}", "{\"name\":null}",
            "{\"status\":\"Available\"}", "{\"status\":false}", "{\"category\":\"../other\"}",
            "{\"hasSugarFreeOption\":\"false\"}", "{\"hasSugarFreeOption\":1}", "{\"sortOrder\":3}",
            "{\"createdAt\":1}", "{\"uid\":\"staff\"}", "{\"category\":\"missing\"}"})
    void rejectsInvalidChanges(String body) {
        rejected(body, false, 400);
    }

    @Test
    void rejectsIncompleteCreatesLongNamesAndUnsafePaths() {
        rejected("{\"name\":\"test\"}", true, 400);
        rejected("{\"name\":\"" + "x".repeat(81) + "\"}", false, 400);
        for (String id : List.of("a/b/c", "..", "x".repeat(129))) {
            assertThrows(MenuProblem.class, () -> service.save(editor, "demo", id, json.readTree(FULL), false));
        }
        assertThrows(MenuProblem.class, () -> service.save(editor, "demo", "vanilla", json.readTree(FULL), true));
        verify(db, never()).runTransaction(any());
    }

    @Test
    void missingDocumentsAndCommitFailuresLeaveCacheAlone() {
        when(flavor.exists()).thenReturn(false);
        rejected(FULL, false, 404);
        when(shop.exists()).thenReturn(false);
        rejected(FULL, true, 404);
        doReturn(ApiFutures.immediateFailedFuture(new RuntimeException("failed"))).when(db).runTransaction(any());
        assertThrows(IllegalStateException.class, () -> service.save(editor, "demo", ID, json.readTree(FULL), false));
        verifyNoInteractions(cache);
    }

    private void rejected(String body, boolean create, int code) {
        var problem = assertThrows(MenuProblem.class,
                () -> service.save(editor, "demo", ID, json.readTree(body), create));
        assertEquals(code, problem.status.value());
        verifyNoInteractions(cache);
        verify(tx, never()).update(any(), anyMap());
        verify(tx, never()).create(any(), any());
    }
}
