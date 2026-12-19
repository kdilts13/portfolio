package com.kdilts.api.security;

import org.springframework.security.web.util.matcher.RequestMatcher;
import java.util.regex.Pattern;

public final class PublicMenuRequestMatcher {
    private static final Pattern PATH = Pattern.compile("^/api/coffee/shops/[^/]+/menu$");
    public static final RequestMatcher GET_MENU = request ->
            "GET".equals(request.getMethod()) && PATH.matcher(request.getRequestURI()).matches();

    private PublicMenuRequestMatcher() {}
}
