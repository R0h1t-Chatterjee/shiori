package com.shiori;

import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.HashMap;
import org.flywaydb.core.api.MigrationVersion;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;

class MigrationTest {
    @Test
    void versionedMigrationsHaveUniqueVersions() throws Exception {
        var resources = new PathMatchingResourcePatternResolver()
                .getResources("classpath*:db/migration/V*__*.sql");
        assertTrue(resources.length > 0, "No versioned SQL migrations found");
        var scripts = new HashMap<MigrationVersion, String>();
        for (var resource : resources) {
            String filename = resource.getFilename();
            var version = MigrationVersion.fromVersion(filename.substring(1, filename.indexOf("__")));
            String previous = scripts.putIfAbsent(version, filename);
            assertTrue(previous == null,
                    () -> "Duplicate migration version " + version + ": " + previous + " and " + filename);
        }
    }
}
