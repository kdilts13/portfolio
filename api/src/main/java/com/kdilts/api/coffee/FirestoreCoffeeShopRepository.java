package com.kdilts.api.coffee;

import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.QueryDocumentSnapshot;
import org.springframework.stereotype.Repository;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ExecutionException;

@Repository
public class FirestoreCoffeeShopRepository implements CoffeeShopRepository {
    private final Firestore firestore;

    public FirestoreCoffeeShopRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    @Override
    public Optional<Shop> findShop(String shopId) {
        try {
            DocumentSnapshot snapshot = firestore.collection("shops").document(shopId).get().get();
            return snapshot.exists() ? Optional.of(mapShop(snapshot)) : Optional.empty();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while loading shop " + shopId, e);
        } catch (ExecutionException e) {
            throw new IllegalStateException("Could not load shop " + shopId, e);
        }
    }

    @Override
    public List<Flavor> findFlavors(String shopId) {
        try {
            List<Flavor> flavors = new ArrayList<>();
            for (QueryDocumentSnapshot snapshot : firestore.collection("shops").document(shopId)
                    .collection("flavors").get().get().getDocuments()) {
                flavors.add(mapFlavor(snapshot));
            }
            flavors.sort(Comparator.comparingInt(Flavor::sortOrder).thenComparing(Flavor::id));
            return List.copyOf(flavors);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while loading flavors for shop " + shopId, e);
        } catch (ExecutionException e) {
            throw new IllegalStateException("Could not load flavors for shop " + shopId, e);
        }
    }

    static Shop mapShop(DocumentSnapshot snapshot) {
        Map<String, Object> data = requiredData(snapshot);
        Object rawCategories = data.get("categories");
        if (!(rawCategories instanceof List<?> entries)) throw invalid(snapshot, "categories");
        List<ShopCategory> categories = new ArrayList<>();
        Set<String> ids = new HashSet<>();
        for (Object entry : entries) {
            if (!(entry instanceof Map<?, ?> category)) throw invalid(snapshot, "categories entry");
            String id = string(category, "id", snapshot);
            if (!ids.add(id)) throw invalid(snapshot, "duplicate category " + id);
            categories.add(new ShopCategory(id, string(category, "label", snapshot)));
        }
        return new Shop(snapshot.getId(), string(data, "name", snapshot), categories);
    }

    static Flavor mapFlavor(DocumentSnapshot snapshot) {
        Map<String, Object> data = requiredData(snapshot);
        Object status = data.get("status");
        if (!(status instanceof String value)) throw invalid(snapshot, "status");
        FlavorStatus flavorStatus;
        try {
            flavorStatus = FlavorStatus.fromValue(value);
        } catch (IllegalArgumentException e) {
            throw invalid(snapshot, "status");
        }
        Object sugarFree = data.get("hasSugarFreeOption");
        if (!(sugarFree instanceof Boolean sugarFreeValue)) throw invalid(snapshot, "hasSugarFreeOption");
        Object order = data.get("sortOrder");
        if (!(order instanceof Long || order instanceof Integer)) {
            throw invalid(snapshot, "sortOrder");
        }
        Number number = (Number) order;
        if (number.longValue() < Integer.MIN_VALUE || number.longValue() > Integer.MAX_VALUE) {
            throw invalid(snapshot, "sortOrder");
        }
        return new Flavor(snapshot.getId(), string(data, "name", snapshot),
                string(data, "category", snapshot), flavorStatus, sugarFreeValue, number.intValue(),
                timestamp(data, "createdAt", snapshot), timestamp(data, "updatedAt", snapshot));
    }

    private static Map<String, Object> requiredData(DocumentSnapshot snapshot) {
        Map<String, Object> data = snapshot.getData();
        if (data == null) throw invalid(snapshot, "document data");
        return data;
    }

    private static String string(Map<?, ?> data, String field, DocumentSnapshot snapshot) {
        Object value = data.get(field);
        if (!(value instanceof String text) || text.isBlank()) throw invalid(snapshot, field);
        return text;
    }

    private static Timestamp timestamp(Map<String, Object> data, String field, DocumentSnapshot snapshot) {
        Object value = data.get(field);
        if (!(value instanceof Timestamp timestamp)) throw invalid(snapshot, field);
        return timestamp;
    }

    private static IllegalStateException invalid(DocumentSnapshot snapshot, String field) {
        return new IllegalStateException("Invalid " + field + " in " + snapshot.getReference().getPath());
    }
}
