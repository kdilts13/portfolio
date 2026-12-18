package com.kdilts.api.coffee;

import org.springframework.http.HttpStatus;

class MenuProblem extends RuntimeException {
    final HttpStatus status;

    MenuProblem(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }

    static MenuProblem invalid() {
        return new MenuProblem(HttpStatus.BAD_REQUEST, "Invalid flavor details");
    }

    static MenuProblem missingShop() {
        return new MenuProblem(HttpStatus.NOT_FOUND, "Shop not found");
    }
}
