package com.kdilts.api.coffee;

import com.google.cloud.firestore.FieldValue;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Query;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Repository;

import java.util.concurrent.ExecutionException;

@Repository
class FirestoreFlavorWriter {
    private final Firestore firestore;

    FirestoreFlavorWriter(Firestore firestore) {
        this.firestore = firestore;
    }

    ManagedFlavor save(String shopId, String id, FlavorEdit edit, boolean create) {
        var shopRef = firestore.collection("shops").document(shopId);
        var flavors = shopRef.collection("flavors");
        var ref = flavors.document(id);
        try {
            return firestore.runTransaction(tx -> {
                var shopDoc = tx.get(shopRef).get();
                if (!shopDoc.exists()) throw MenuProblem.missingShop();
                Shop shop = FirestoreCoffeeShopRepository.mapShop(shopDoc);
                var doc = tx.get(ref).get();
                ManagedFlavor current = doc.exists()
                        ? ManagedFlavor.from(FirestoreCoffeeShopRepository.mapFlavor(doc)) : null;
                var fields = edit.changes();
                fields.put("updatedAt", FieldValue.serverTimestamp());

                if (!create) {
                    if (current == null) throw new MenuProblem(HttpStatus.NOT_FOUND, "Flavor not found");
                    var result = edit.apply(id, current, current.sortOrder(), shop);
                    tx.update(ref, fields);
                    return result;
                }

                // A retry after a lost response must never overwrite a newer edit.
                if (current != null) {
                    if (current.equals(edit.apply(id, current, current.sortOrder(), shop))) return current;
                    throw new MenuProblem(HttpStatus.CONFLICT, "Flavor already exists");
                }
                var last = tx.get(flavors.orderBy("sortOrder", Query.Direction.DESCENDING).limit(1))
                        .get().getDocuments();
                int order = last.isEmpty() ? 0 : Math.incrementExact(Math.toIntExact(last.getFirst().getLong("sortOrder")));
                var result = edit.apply(id, null, order, shop);
                fields.put("createdAt", FieldValue.serverTimestamp());
                fields.put("sortOrder", order);
                tx.create(ref, fields);
                return result;
            }).get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while saving flavor", e);
        } catch (ExecutionException e) {
            for (Throwable cause = e.getCause(); cause != null; cause = cause.getCause()) {
                if (cause instanceof MenuProblem problem) throw problem;
            }
            throw new IllegalStateException("Could not save flavor", e);
        }
    }
}
