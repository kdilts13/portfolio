package com.kdilts.api;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Arrays;

import com.kdilts.api.web.ApiController;

@WebMvcTest(ApiController.class)
@AutoConfigureMockMvc(addFilters = false)
class ApiControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void meEndpointReturnsNotAuthorized() throws Exception {
        mockMvc.perform(get("/api/me"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void unapprovedUserWithoutPermissionGetsEmptyArray() throws Exception {
        assertMe(false, "[]", "ROLE_USER");
    }

    @Test
    void approvedUserWithoutPermissionGetsEmptyArray() throws Exception {
        assertMe(true, "[]", "ROLE_USER", "ROLE_APPROVED");
    }

    @Test
    void unapprovedUserReceivesOnlyRecognizedPermissionOnce() throws Exception {
        assertMe(false, "[\"coffee-shop.preview\"]", "ROLE_USER",
                "PERMISSION_coffee-shop.preview", "PERMISSION_coffee-shop.preview",
                "PERMISSION_unknown", "ROLE_APPROVED_EXAMPLE");
    }

    @Test
    void approvedUserReceivesRecognizedPermission() throws Exception {
        assertMe(true, "[\"coffee-shop.preview\"]", "ROLE_USER", "ROLE_APPROVED",
                "PERMISSION_coffee-shop.preview");
    }

    private void assertMe(boolean approved, String permissions, String... authorities) throws Exception {
        var grants = Arrays.stream(authorities).map(SimpleGrantedAuthority::new).toList();
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("user", null, grants));
        try {
            mockMvc.perform(get("/api/me")
                            .requestAttr("firebaseUid", "firebase-user-id")
                            .requestAttr("firebaseEmail", "user@example.com")
                            .requestAttr("firebaseApproved", approved))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.uid").value("firebase-user-id"))
                    .andExpect(jsonPath("$.email").value("user@example.com"))
                    .andExpect(jsonPath("$.approved").value(approved))
                    .andExpect(content().json("{\"permissions\":" + permissions + "}"));
        } finally {
            SecurityContextHolder.clearContext();
        }
    }
}
