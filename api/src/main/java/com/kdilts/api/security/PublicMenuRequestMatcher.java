package com.kdilts.api.security;

import org.springframework.security.web.util.matcher.RegexRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;

public final class PublicMenuRequestMatcher {
    public static final RequestMatcher GET_MENU = new RegexRequestMatcher(
            "^/api/coffee/shops/[^/]+/menu$", "GET");

    private PublicMenuRequestMatcher() {}
}
