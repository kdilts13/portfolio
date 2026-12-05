package com.kdilts.api.coffee;

import com.google.cloud.Timestamp;
import com.google.cloud.firestore.CollectionReference;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.QueryDocumentSnapshot;
import com.google.cloud.firestore.QuerySnapshot;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class FirestoreCoffeeShopRepositoryTest {
    private final Firestore firestore = mock(Firestore.class);
    private final CollectionReference shops = mock(CollectionReference.class);
    private final DocumentReference shopRef = mock(DocumentReference.class);
    private final CollectionReference flavorCollection = mock(CollectionReference.class);
    private final FirestoreCoffeeShopRepository repository = new FirestoreCoffeeShopRepository(firestore);

    private void setup(String shopId) {
        when(firestore.collection("shops")).thenReturn(shops);
        when(shops.document(shopId)).thenReturn(shopRef);
    }

    private DocumentSnapshot document(String id, Map<String, Object> data) {
        DocumentSnapshot snapshot = mock(DocumentSnapshot.class);
        DocumentReference reference = mock(DocumentReference.class);
        when(snapshot.getId()).thenReturn(id);
        when(snapshot.getData()).thenReturn(data);
        when(snapshot.getReference()).thenReturn(reference);
        when(reference.getPath()).thenReturn("shops/demo/flavors/" + id);
        return snapshot;
    }

    private QueryDocumentSnapshot flavor(String id, int order) {
        QueryDocumentSnapshot snapshot = mock(QueryDocumentSnapshot.class);
        DocumentReference reference = mock(DocumentReference.class);
        when(snapshot.getReference()).thenReturn(reference);
        when(reference.getPath()).thenReturn("shops/demo/flavors/" + id);
        when(snapshot.getId()).thenReturn(id);
        when(snapshot.getData()).thenReturn(Map.of(
                "name", id, "category", "classic", "status", "available",
                "hasSugarFreeOption", true, "sortOrder", order,
                "createdAt", Timestamp.ofTimeSecondsAndNanos(1, 0),
                "updatedAt", Timestamp.ofTimeSecondsAndNanos(2, 0)));
        return snapshot;
    }

    @Test
    void mapsShopAndPreservesCategoryOrder() {
        DocumentSnapshot snapshot = document("demo", Map.of("name", "Demo", "categories", List.of(
                Map.of("id", "fruit", "label", "Fruit"),
                Map.of("id", "classic", "label", "Classic"))));
        Shop shop = FirestoreCoffeeShopRepository.mapShop(snapshot);
        assertEquals("demo", shop.id());
        assertEquals("Demo", shop.name());
        assertEquals(List.of("fruit", "classic"), shop.categories().stream().map(ShopCategory::id).toList());
        assertEquals("Fruit", shop.categories().getFirst().label());
    }

    @Test
    void mapsFlavorStatusAndRequiredFields() {
        QueryDocumentSnapshot snapshot = flavor("vanilla", 3);
        Flavor mapped = FirestoreCoffeeShopRepository.mapFlavor(snapshot);
        assertEquals("vanilla", mapped.id());
        assertEquals(FlavorStatus.AVAILABLE, mapped.status());
        assertTrue(mapped.hasSugarFreeOption());
        assertEquals(3, mapped.sortOrder());
        assertEquals(Timestamp.ofTimeSecondsAndNanos(1, 0), mapped.createdAt());
        assertEquals(FlavorStatus.UNAVAILABLE, FlavorStatus.fromValue("unavailable"));
        assertEquals(FlavorStatus.HIDDEN, FlavorStatus.fromValue("hidden"));
        assertThrows(IllegalArgumentException.class, () -> FlavorStatus.fromValue("archived"));
        when(snapshot.getData()).thenReturn(Map.of("status", "archived"));
        assertThrows(IllegalStateException.class, () -> FirestoreCoffeeShopRepository.mapFlavor(snapshot));
    }

    @Test
    void missingShopReturnsEmpty() throws Exception {
        setup("missing");
        DocumentSnapshot snapshot = mock(DocumentSnapshot.class);
        when(shopRef.get()).thenReturn(completed(snapshot));
        assertTrue(repository.findShop("missing").isEmpty());
    }

    @Test
    void emptyCollectionAndDeterministicShopScopedOrder() throws Exception {
        setup("demo");
        when(shopRef.collection("flavors")).thenReturn(flavorCollection);
        QuerySnapshot result = mock(QuerySnapshot.class);
        when(flavorCollection.get()).thenReturn(completed(result));
        when(result.getDocuments()).thenReturn(List.of());
        assertTrue(repository.findFlavors("demo").isEmpty());
        List<QueryDocumentSnapshot> documents = List.of(flavor("z", 2), flavor("b", 1), flavor("a", 1));
        when(result.getDocuments()).thenReturn(documents);
        assertEquals(List.of("a", "b", "z"), repository.findFlavors("demo").stream().map(Flavor::id).toList());
        verify(shops, times(2)).document("demo");
        verify(shopRef, times(2)).collection("flavors");
    }

    private static <T> com.google.api.core.ApiFuture<T> completed(T value) {
        return com.google.api.core.ApiFutures.immediateFuture(value);
    }
}
