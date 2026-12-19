package com.kdilts.api.coffee;

import java.util.List;
import java.util.Optional;

public interface CoffeeShopRepository {
    Optional<Shop> findShop(String shopId);
    List<Flavor> findFlavors(String shopId);
}
