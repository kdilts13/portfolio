package com.kdilts.api.coffee;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class PublicMenuService {
    private static final Logger log = LoggerFactory.getLogger(PublicMenuService.class);
    private final CoffeeShopRepository repository;

    public PublicMenuService(CoffeeShopRepository repository) {
        this.repository = repository;
    }

    public Optional<PublicMenuResponse> findMenu(String shopId) {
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
