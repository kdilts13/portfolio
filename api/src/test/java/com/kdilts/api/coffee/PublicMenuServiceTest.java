package com.kdilts.api.coffee;

import com.google.cloud.Timestamp;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PublicMenuServiceTest {
    private final CoffeeShopRepository repository = mock(CoffeeShopRepository.class);
    private final PublicMenuService service = new PublicMenuService(repository,
            new PublicMenuCacheProperties(java.time.Duration.ofSeconds(60), java.time.Duration.ofSeconds(15), 100));

    @Test
    void preservesOrderAndFiltersHiddenAndUnknownCategories() {
        when(repository.findShop("demo")).thenReturn(Optional.of(new Shop("demo", "Coffee Shop", List.of(
                new ShopCategory("fruit", "Fruit"), new ShopCategory("classic", "Classic"),
                new ShopCategory("empty", "Empty")))));
        when(repository.findFlavors("demo")).thenReturn(List.of(
                flavor("blackberry", "fruit", FlavorStatus.UNAVAILABLE),
                flavor("vanilla", "classic", FlavorStatus.AVAILABLE),
                flavor("hidden", "fruit", FlavorStatus.HIDDEN),
                flavor("orphan", "unknown", FlavorStatus.AVAILABLE)));

        PublicMenuResponse menu = service.findMenu("demo").orElseThrow();
        assertEquals("demo", menu.shopId());
        assertEquals("Coffee Shop", menu.name());
        assertEquals(List.of("fruit", "classic", "empty"), menu.categories().stream().map(PublicMenuResponse.Category::id).toList());
        assertEquals(List.of("blackberry", "vanilla"), menu.flavors().stream().map(PublicMenuResponse.MenuFlavor::id).toList());
        assertEquals(List.of("unavailable", "available"), menu.flavors().stream().map(PublicMenuResponse.MenuFlavor::status).toList());
    }

    @Test
    void handlesMissingShopAndEmptyCollections() {
        when(repository.findShop("missing")).thenReturn(Optional.empty());
        assertTrue(service.findMenu("missing").isEmpty());
        verify(repository, never()).findFlavors("missing");
        when(repository.findShop("demo")).thenReturn(Optional.of(new Shop("demo", "Coffee Shop", List.of())));
        when(repository.findFlavors("demo")).thenReturn(List.of(flavor("orphan", "classic", FlavorStatus.AVAILABLE)));
        PublicMenuResponse menu = service.findMenu("demo").orElseThrow();
        assertTrue(menu.categories().isEmpty());
        assertTrue(menu.flavors().isEmpty());
        when(repository.findFlavors("demo")).thenReturn(List.of());
        service.invalidateMenu("demo");
        assertTrue(service.findMenu("demo").orElseThrow().flavors().isEmpty());
    }

    private Flavor flavor(String id, String category, FlavorStatus status) {
        Timestamp now = Timestamp.now();
        return new Flavor(id, id, category, status, true, 1, now, now);
    }
}
