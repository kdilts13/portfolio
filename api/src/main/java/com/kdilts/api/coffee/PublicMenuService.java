package com.kdilts.api.coffee;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.github.benmanes.caffeine.cache.Expiry;
import com.github.benmanes.caffeine.cache.Ticker;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class PublicMenuService {
    private static final Logger log = LoggerFactory.getLogger(PublicMenuService.class);
    private final CoffeeShopRepository repository;
    private final Cache<String, Optional<PublicMenuResponse>> cache;

    @Autowired
    public PublicMenuService(CoffeeShopRepository repository, PublicMenuCacheProperties properties) {
        this(repository, properties, Ticker.systemTicker());
    }

    PublicMenuService(CoffeeShopRepository repository, PublicMenuCacheProperties properties, Ticker ticker) {
        this.repository = repository;
        long successNanos = properties.successTtl().toNanos();
        long missingNanos = properties.missingTtl().toNanos();
        this.cache = Caffeine.newBuilder().maximumSize(properties.maximumSize()).ticker(ticker)
                .expireAfter(new Expiry<String, Optional<PublicMenuResponse>>() {
                    @Override
                    public long expireAfterCreate(String key, Optional<PublicMenuResponse> value, long currentTime) {
                        return value.isPresent() ? successNanos : missingNanos;
                    }

                    @Override
                    public long expireAfterUpdate(String key, Optional<PublicMenuResponse> value,
                                                  long currentTime, long currentDuration) {
                        return currentDuration;
                    }

                    @Override
                    public long expireAfterRead(String key, Optional<PublicMenuResponse> value,
                                                long currentTime, long currentDuration) {
                        return currentDuration;
                    }
                }).build();
    }

    public Optional<PublicMenuResponse> findMenu(String shopId) {
        return cache.get(shopId, this::loadMenu);
    }

    public void invalidateMenu(String shopId) {
        cache.invalidate(shopId);
    }

    long cachedEntryCount() {
        cache.cleanUp();
        return cache.estimatedSize();
    }

    private Optional<PublicMenuResponse> loadMenu(String shopId) {
        return repository.findShop(shopId).map(shop -> {
            List<PublicMenuResponse.Category> categories = shop.categories().stream()
                    .map(category -> new PublicMenuResponse.Category(category.id(), category.label())).toList();
            Set<String> categoryIds = shop.categories().stream().map(ShopCategory::id).collect(Collectors.toSet());
            List<PublicMenuResponse.MenuFlavor> flavors = repository.findFlavors(shopId).stream()
                    .filter(flavor -> flavor.status() != FlavorStatus.HIDDEN)
                    .filter(flavor -> {
                        if (categoryIds.contains(flavor.category())) return true;
                        log.warn("Flavor {} in shop {} references missing category {}",
                                flavor.id(), shopId, flavor.category());
                        return false;
                    })
                    .map(flavor -> new PublicMenuResponse.MenuFlavor(flavor.id(), flavor.name(),
                            flavor.category(), flavor.status().value(), flavor.hasSugarFreeOption()))
                    .toList();
            return new PublicMenuResponse(shop.id(), shop.name(), categories, flavors);
        });
    }
}
