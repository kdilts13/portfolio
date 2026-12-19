package com.kdilts.api.coffee;

import com.fasterxml.jackson.databind.JsonNode;
import com.kdilts.api.security.FirebaseAuthFilter;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
class MenuManagementService {
    record Menu(String shopId, String name, List<ShopCategory> categories, List<ManagedFlavor> flavors) {}

    private final CoffeeShopRepository repository;
    private final FirestoreFlavorWriter writer;
    private final PublicMenuService publicMenus;

    MenuManagementService(CoffeeShopRepository repository, FirestoreFlavorWriter writer, PublicMenuService publicMenus) {
        this.repository = repository;
        this.writer = writer;
        this.publicMenus = publicMenus;
    }

    private void authorize(Authentication user, String shopId) {
        if (!Shop.ID.matcher(shopId).matches()) throw new MenuProblem(HttpStatus.BAD_REQUEST, "Invalid shop ID");
        if (user == null || !user.isAuthenticated()
                || !user.getAuthorities().contains(FirebaseAuthFilter.coffeeEditor(shopId))) {
            throw new MenuProblem(HttpStatus.FORBIDDEN, "Shop access denied");
        }
    }

    Menu load(Authentication user, String shopId) {
        authorize(user, shopId);
        Shop shop = repository.findShop(shopId).orElseThrow(MenuProblem::missingShop);
        return new Menu(shop.id(), shop.name(), shop.categories(),
                repository.findFlavors(shopId).stream().map(ManagedFlavor::from).toList());
    }

    ManagedFlavor save(Authentication user, String shopId, String id, JsonNode body, boolean create) {
        authorize(user, shopId);
        var edit = FlavorEdit.parse(id, body, create);
        var saved = writer.save(shopId, id, edit, create);
        publicMenus.invalidateMenu(shopId);
        return saved;
    }
}
