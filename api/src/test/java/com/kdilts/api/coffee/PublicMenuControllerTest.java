package com.kdilts.api.coffee;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(controllers = PublicMenuController.class, excludeAutoConfiguration = org.springframework.boot.autoconfigure.security.servlet.SecurityAutoConfiguration.class)
class PublicMenuControllerTest {
    @Autowired MockMvc mvc;
    @MockBean PublicMenuService service;

    @Test
    void returnsPublicContractWithoutInternalFields() throws Exception {
        when(service.findMenu("demo")).thenReturn(Optional.of(new PublicMenuResponse("demo", "Coffee Shop",
                List.of(new PublicMenuResponse.Category("classic", "Classic")),
                List.of(new PublicMenuResponse.MenuFlavor("vanilla", "Vanilla", "classic", "available", true)))));
        mvc.perform(get("/api/coffee/shops/demo/menu")).andExpect(status().isOk())
                .andExpect(jsonPath("$.shopId").value("demo"))
                .andExpect(jsonPath("$.name").value("Coffee Shop"))
                .andExpect(jsonPath("$.categories[0].id").value("classic"))
                .andExpect(jsonPath("$.flavors[0].status").value("available"))
                .andExpect(jsonPath("$.flavors[0].createdAt").doesNotExist())
                .andExpect(jsonPath("$.flavors[0].sortOrder").doesNotExist());
    }

    @Test
    void validatesBeforeRepositoryAndHandlesMissingAndFailure() throws Exception {
        mvc.perform(get("/api/coffee/shops/Bad_ID/menu")).andExpect(status().isBadRequest());
        verify(service, never()).findMenu(anyString());
        when(service.findMenu("missing")).thenReturn(Optional.empty());
        mvc.perform(get("/api/coffee/shops/missing/menu")).andExpect(status().isNotFound());
        when(service.findMenu("demo")).thenThrow(new IllegalStateException("internal/firestore/path"));
        mvc.perform(get("/api/coffee/shops/demo/menu")).andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.error").value("Menu unavailable"))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("firestore"))));
    }
}
