package com.kdilts.api.coffee;

import com.github.benmanes.caffeine.cache.Ticker;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PublicMenuCacheTest {
    private final CoffeeShopRepository repository = mock(CoffeeShopRepository.class);
    private final FakeTicker ticker = new FakeTicker();
    private final PublicMenuService service = service(100);

    private PublicMenuService service(long maximumSize) {
        return new PublicMenuService(repository,
                new PublicMenuCacheProperties(Duration.ofSeconds(60), Duration.ofSeconds(15), maximumSize), ticker);
    }

    private Shop shop(String id, String name) {
        return new Shop(id, name, List.of(new ShopCategory("classic", "Classic")));
    }

    @Test
    void cachesImmutableSuccessesAndEmptyMenusByShop() {
        when(repository.findShop("demo")).thenReturn(Optional.of(shop("demo", "Coffee Shop")));
        when(repository.findFlavors("demo")).thenReturn(List.of());
        when(repository.findShop("other")).thenReturn(Optional.of(shop("other", "Other Shop")));
        when(repository.findFlavors("other")).thenReturn(List.of());

        PublicMenuResponse first = service.findMenu("demo").orElseThrow();
        assertSame(first, service.findMenu("demo").orElseThrow());
        assertEquals("Other Shop", service.findMenu("other").orElseThrow().name());
        assertTrue(first.flavors().isEmpty());
        assertThrows(UnsupportedOperationException.class,
                () -> first.categories().add(new PublicMenuResponse.Category("new", "New")));
        assertThrows(UnsupportedOperationException.class,
                () -> first.flavors().add(new PublicMenuResponse.MenuFlavor("x", "X", "classic", "available", false)));
        verify(repository, times(1)).findShop("demo");
        verify(repository, times(1)).findFlavors("demo");
        verify(repository, times(1)).findShop("other");
    }

    @Test
    void successfulEntryExpiresFromPopulationEvenWhenRead() {
        AtomicReference<Shop> current = new AtomicReference<>(shop("demo", "Original"));
        when(repository.findShop("demo")).thenAnswer(invocation -> Optional.of(current.get()));
        when(repository.findFlavors("demo")).thenReturn(List.of());
        assertEquals("Original", service.findMenu("demo").orElseThrow().name());
        current.set(shop("demo", "Updated"));
        ticker.advance(Duration.ofSeconds(59));
        assertEquals("Original", service.findMenu("demo").orElseThrow().name());
        ticker.advance(Duration.ofSeconds(2));
        assertEquals("Updated", service.findMenu("demo").orElseThrow().name());
        verify(repository, times(2)).findShop("demo");
        verify(repository, times(2)).findFlavors("demo");
    }

    @Test
    void missingEntryExpiresSoonerAndCanBecomeAvailable() {
        AtomicReference<Optional<Shop>> current = new AtomicReference<>(Optional.empty());
        when(repository.findShop("demo")).thenAnswer(invocation -> current.get());
        when(repository.findFlavors("demo")).thenReturn(List.of());
        assertTrue(service.findMenu("demo").isEmpty());
        ticker.advance(Duration.ofSeconds(14));
        assertTrue(service.findMenu("demo").isEmpty());
        current.set(Optional.of(shop("demo", "Now Open")));
        ticker.advance(Duration.ofSeconds(2));
        assertEquals("Now Open", service.findMenu("demo").orElseThrow().name());
        verify(repository, times(2)).findShop("demo");
        verify(repository, times(1)).findFlavors("demo");
    }

    @Test
    void failuresAreNotCachedAndExpiredDataIsNotServed() {
        when(repository.findShop("demo"))
                .thenThrow(new IllegalStateException("temporary"))
                .thenReturn(Optional.of(shop("demo", "Open")))
                .thenThrow(new IllegalStateException("reload failed"))
                .thenReturn(Optional.of(shop("demo", "Recovered")));
        when(repository.findFlavors("demo")).thenReturn(List.of());
        assertThrows(IllegalStateException.class, () -> service.findMenu("demo"));
        assertEquals("Open", service.findMenu("demo").orElseThrow().name());
        ticker.advance(Duration.ofSeconds(61));
        assertThrows(IllegalStateException.class, () -> service.findMenu("demo"));
        assertEquals("Recovered", service.findMenu("demo").orElseThrow().name());
        verify(repository, times(4)).findShop("demo");
    }

    @Test
    void invalidationAffectsOnlyTheSelectedShopAndIncludesMissingEntries() {
        AtomicReference<Shop> current = new AtomicReference<>(shop("demo", "Before"));
        when(repository.findShop("demo")).thenAnswer(invocation -> Optional.of(current.get()));
        when(repository.findShop("other")).thenReturn(Optional.of(shop("other", "Other")));
        when(repository.findShop("missing")).thenReturn(Optional.empty(), Optional.of(shop("missing", "Found")));
        when(repository.findFlavors(anyString())).thenReturn(List.of());
        assertEquals("Before", service.findMenu("demo").orElseThrow().name());
        service.findMenu("other");
        assertTrue(service.findMenu("missing").isEmpty());
        current.set(shop("demo", "After"));
        service.invalidateMenu("demo");
        service.invalidateMenu("missing");
        assertEquals("After", service.findMenu("demo").orElseThrow().name());
        assertEquals("Other", service.findMenu("other").orElseThrow().name());
        assertEquals("Found", service.findMenu("missing").orElseThrow().name());
        verify(repository, times(1)).findShop("other");
        verify(repository, times(2)).findShop("demo");
        verify(repository, times(2)).findShop("missing");
    }

    @Test
    void boundsSuccessAndMissingEntriesTogether() {
        PublicMenuService small = service(2);
        when(repository.findShop("one")).thenReturn(Optional.of(shop("one", "One")));
        when(repository.findFlavors("one")).thenReturn(List.of());
        small.findMenu("one");
        small.findMenu("missing-one");
        small.findMenu("missing-two");
        assertTrue(small.cachedEntryCount() <= 2);
    }

    @Test
    void concurrentRequestsForOneShopUseOneLoad() throws Exception {
        CountDownLatch loading = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        when(repository.findShop("demo")).thenAnswer(invocation -> {
            loading.countDown();
            if (!release.await(5, TimeUnit.SECONDS)) throw new AssertionError("load timeout");
            return Optional.of(shop("demo", "Coffee Shop"));
        });
        when(repository.findFlavors("demo")).thenReturn(List.of());
        try (var pool = Executors.newFixedThreadPool(8)) {
            var tasks = java.util.stream.IntStream.range(0, 8)
                    .mapToObj(index -> pool.submit(() -> service.findMenu("demo").orElseThrow())).toList();
            assertTrue(loading.await(5, TimeUnit.SECONDS));
            release.countDown();
            for (var task : tasks) assertEquals("Coffee Shop", task.get(5, TimeUnit.SECONDS).name());
        } finally {
            release.countDown();
        }
        verify(repository, times(1)).findShop("demo");
        verify(repository, times(1)).findFlavors("demo");
    }

    @Test
    void differentShopsLoadConcurrently() throws Exception {
        CountDownLatch bothLoading = new CountDownLatch(2);
        CountDownLatch release = new CountDownLatch(1);
        when(repository.findShop(anyString())).thenAnswer(invocation -> {
            String id = invocation.getArgument(0);
            bothLoading.countDown();
            if (!release.await(5, TimeUnit.SECONDS)) throw new AssertionError("load timeout");
            return Optional.of(shop(id, id));
        });
        when(repository.findFlavors(anyString())).thenReturn(List.of());
        try (var pool = Executors.newFixedThreadPool(2)) {
            var first = pool.submit(() -> service.findMenu("first").orElseThrow());
            var second = pool.submit(() -> service.findMenu("second").orElseThrow());
            assertTrue(bothLoading.await(5, TimeUnit.SECONDS));
            release.countDown();
            assertEquals("first", first.get(5, TimeUnit.SECONDS).shopId());
            assertEquals("second", second.get(5, TimeUnit.SECONDS).shopId());
        } finally {
            release.countDown();
        }
    }

    @Test
    void malformedFlavorLoadCanBeRetried() {
        when(repository.findShop("demo")).thenReturn(Optional.of(shop("demo", "Coffee Shop")));
        when(repository.findFlavors("demo"))
                .thenThrow(new IllegalStateException("malformed persisted flavor"))
                .thenReturn(List.of());
        assertThrows(IllegalStateException.class, () -> service.findMenu("demo"));
        assertTrue(service.findMenu("demo").orElseThrow().flavors().isEmpty());
        verify(repository, times(2)).findShop("demo");
        verify(repository, times(2)).findFlavors("demo");
    }

    @Test
    void rejectsInvalidConfiguration() {
        assertThrows(IllegalArgumentException.class, () -> new PublicMenuCacheProperties(Duration.ZERO, Duration.ofSeconds(15), 100));
        assertThrows(IllegalArgumentException.class, () -> new PublicMenuCacheProperties(Duration.ofSeconds(60), Duration.ofSeconds(-1), 100));
        assertThrows(IllegalArgumentException.class, () -> new PublicMenuCacheProperties(Duration.ofSeconds(60), Duration.ofSeconds(15), 0));
    }

    private static final class FakeTicker implements Ticker {
        private final AtomicLong nanos = new AtomicLong();
        @Override public long read() { return nanos.get(); }
        void advance(Duration duration) { nanos.addAndGet(duration.toNanos()); }
    }
}
