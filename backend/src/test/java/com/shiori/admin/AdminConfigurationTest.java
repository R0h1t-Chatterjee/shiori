package com.shiori.admin;

import static org.junit.jupiter.api.Assertions.*;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.web.ErrorProperties;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.json.JsonParserFactory;
import org.springframework.boot.web.server.autoconfigure.ForwardedHeaderStrategy;
import org.springframework.boot.web.server.autoconfigure.ServerProperties;
import org.springframework.core.env.PropertiesPropertySource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.support.PropertiesLoaderUtils;
import org.springframework.mock.env.MockEnvironment;

class AdminConfigurationTest {
    private Properties profile() throws IOException {
        return PropertiesLoaderUtils.loadProperties(new ClassPathResource("application-admin.properties"));
    }

    private Binder profileBinder() throws IOException {
        var environment = new MockEnvironment();
        environment.getPropertySources().addFirst(new PropertiesPropertySource("admin-profile", profile()));
        return Binder.get(environment);
    }

    @Test void profileDisablesForwardedHeadersThroughTheCurrentServerBinding() throws IOException {
        var server = profileBinder().bind("server", ServerProperties.class).get();
        assertEquals(ForwardedHeaderStrategy.NONE, server.getRequest().getHeader().getForwarded().getStrategy());
    }

    @Test void profileBindsErrorDisclosureSettingsToTheCurrentErrorConfiguration() throws IOException {
        var binding = profileBinder().bind("spring.web.error", ErrorProperties.class);
        assertTrue(binding.isBound(), "The profile must configure the current error properties explicitly");
        var errors = binding.get();
        assertEquals(ErrorProperties.IncludeAttribute.NEVER, errors.getIncludeMessage());
        assertEquals(ErrorProperties.IncludeAttribute.NEVER, errors.getIncludeStacktrace());
        assertEquals(ErrorProperties.IncludeAttribute.NEVER, errors.getIncludeBindingErrors());
    }

    @Test void metadataDocumentsEveryCustomProfilePropertyForIdeDiscovery() throws IOException {
        var resource = new ClassPathResource("META-INF/spring-configuration-metadata.json");
        assertTrue(resource.exists(), "Configuration metadata must be available on the application classpath");
        var metadata = JsonParserFactory.getJsonParser().parseMap(resource.getContentAsString(StandardCharsets.UTF_8));
        List<?> properties = assertInstanceOf(List.class, metadata.get("properties"));
        Set<String> documented = new HashSet<>();
        for (Object value : properties) {
            Map<?, ?> property = assertInstanceOf(Map.class, value);
            String name = assertInstanceOf(String.class, property.get("name"));
            if (!name.startsWith("shiori.admin.")) continue;
            assertTrue(documented.add(name), "Custom property metadata must not contain duplicates");
            assertFalse(assertInstanceOf(String.class, property.get("type")).isBlank());
            assertFalse(assertInstanceOf(String.class, property.get("description")).isBlank());
            if (name.endsWith("totp-key")) assertFalse(property.containsKey("defaultValue"));
        }
        Set<String> configured = new HashSet<>();
        for (String name : profile().stringPropertyNames()) {
            if (name.startsWith("shiori.admin.")) configured.add(name);
        }
        assertEquals(configured, documented, "IDE metadata must cover the actual custom profile settings");
    }

    @Test void adminProfileDoesNotOverrideMemberSessionCookiePolicy() throws IOException {
        Properties properties = profile();
        assertFalse(properties.containsKey("server.servlet.session.cookie.secure"));
        assertFalse(properties.containsKey("server.servlet.session.cookie.http-only"));
        assertFalse(properties.containsKey("server.servlet.session.cookie.same-site"));
        Properties legacy = PropertiesLoaderUtils.loadProperties(
                new ClassPathResource("application-sentinel.properties"));
        assertEquals("classpath:application-admin.properties", legacy.getProperty("spring.config.import"));
    }
}
