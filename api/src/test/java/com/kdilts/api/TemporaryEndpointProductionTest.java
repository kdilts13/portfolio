package com.kdilts.api;

import com.google.cloud.firestore.Firestore;
import com.kdilts.api.config.FirebaseAdminConfig;
import com.kdilts.api.web.CoffeePreviewTestController;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Bean;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;

@SpringBootTest(properties = "spring.main.allow-bean-definition-overriding=true")
class TemporaryEndpointProductionTest {
    @Autowired
    ApplicationContext context;

    @TestConfiguration
    static class OverrideConfig {
        @Bean
        FirebaseAdminConfig firebaseAdminConfig() {
            return mock(FirebaseAdminConfig.class);
        }

        @Bean
        Firestore firestore() {
            return mock(Firestore.class);
        }
    }

    @Test
    void temporaryControllerIsAbsentOutsideLocalProfile() {
        assertTrue(context.getBeansOfType(CoffeePreviewTestController.class).isEmpty());
    }
}
