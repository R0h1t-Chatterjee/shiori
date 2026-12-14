# Backend third-party notices

admin security adds **ZXing Core 3.5.4**, maintained by the ZXing project, solely for local authenticator-enrollment QR encoding. No secret is sent to an external image service. The [release](https://github.com/zxing/zxing/releases/tag/zxing-3.5.4), [Maven project dependency record](https://zxing.github.io/zxing/dependency-management.html) and [Apache-2.0 licence](https://github.com/zxing/zxing/blob/zxing-3.5.4/LICENSE) identify its provenance. Preserve the dependency's licence/notice resources when distributing the application JAR; this record does not choose a SHIORI project licence.

Existing Spring/Spring Security, PostgreSQL JDBC, Flyway and test dependencies remain governed by their own upstream licences. No unrelated dependency was upgraded. RFC6238/JCA implementation is independently authored; it does not copy the RFC's Java sample. Deployment/distribution review remains the team's responsibility.

The inspected Core JAR contains no separate licence/notice resource. The [exact upstream Apache-2.0 licence](src/main/resources/META-INF/licenses/zxing-core-LICENSE.txt) is therefore included in backend resources and copied by Maven into the application classpath. Preserve it and this attribution record in distributions. No separate upstream NOTICE was asserted or invented.
