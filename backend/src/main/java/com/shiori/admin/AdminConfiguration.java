package com.shiori.admin;

import java.time.Clock;
import java.util.HashMap;
import java.util.Base64;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;
import org.springframework.security.web.context.NullSecurityContextRepository;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import org.springframework.security.web.csrf.XorCsrfTokenRequestAttributeHandler;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@Configuration
@EnableMethodSecurity
public class AdminConfiguration {
    @Bean @ConditionalOnMissingBean(Clock.class) public Clock adminClock() { return Clock.systemUTC(); }
    @Bean public AdminCrypto adminCrypto(@Value("${shiori.admin.totp-key:}") String key,
            @Value("${shiori.admin.key-version:v1}") String version,
            @Value("${shiori.admin.previous-totp-key:}") String previous,
            @Value("${shiori.admin.previous-key-version:}") String previousVersion) {
        var keys = new HashMap<String,byte[]>();
        try {
            if(!key.isBlank()) keys.put(version,Base64.getDecoder().decode(key));
            if(!previous.isBlank()) {
                if(previousVersion.isBlank() || previousVersion.equals(version)) throw new IllegalArgumentException();
                keys.put(previousVersion,Base64.getDecoder().decode(previous));
            }
        } catch(IllegalArgumentException e) { throw new IllegalStateException("Invalid ADMIN encryption configuration"); }
        return new AdminCrypto(keys,version);
    }
    @Bean public AdminStore adminStore(JdbcTemplate jdbc,PlatformTransactionManager manager) { return new AdminStore(jdbc,new TransactionTemplate(manager)); }
    @Bean public AdminService adminService(AdminStore store,AdminCrypto crypto,Clock clock,
            @Value("${shiori.admin.enabled:false}") boolean enabled,
            @Value("${shiori.admin.idle-seconds:900}") long idle,
            @Value("${shiori.admin.absolute-seconds:28800}") long absolute) {
        return new AdminService(store,crypto,new AdminIdentity(),new BCryptPasswordEncoder(12),clock,enabled,idle,absolute);
    }
    @Bean @Order(1) @ConditionalOnWebApplication
    public SecurityFilterChain adminChain(HttpSecurity http,AdminService service) throws Exception {
        HttpSessionCsrfTokenRepository csrf = new HttpSessionCsrfTokenRepository();
        csrf.setHeaderName("X-ADMIN-CSRF"); csrf.setSessionAttributeName("ADMIN_CSRF");
        http.securityMatcher("/api/admin/**")
            .securityContext(context -> context.securityContextRepository(new NullSecurityContextRepository()))
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .requestCache(cache -> cache.disable())
            .csrf(config -> config.csrfTokenRepository(csrf).csrfTokenRequestHandler(new XorCsrfTokenRequestAttributeHandler()))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(org.springframework.http.HttpMethod.GET,"/api/admin/auth/csrf").permitAll()
                .requestMatchers(org.springframework.http.HttpMethod.POST,"/api/admin/auth/login","/api/admin/auth/mfa/verify","/api/admin/auth/mfa/cancel","/api/admin/auth/logout","/api/admin/auth/enrollment/start","/api/admin/auth/enrollment/verify","/api/admin/auth/recovery").permitAll()
                .requestMatchers("/api/admin/identities","/api/admin/identities/status","/api/admin/identities/invitation","/api/admin/security/audit").hasAuthority("ADMIN_SUPER_ADMIN")
                .requestMatchers("/api/admin/dashboard","/api/admin/auth/session","/api/admin/auth/reauthenticate","/api/admin/auth/recovery-codes","/api/admin/auth/password").hasAnyAuthority("ADMIN_SUPER_ADMIN","ADMIN_MODERATOR")
                .anyRequest().denyAll())
            .addFilterBefore(new AdminSessionFilter(service),AnonymousAuthenticationFilter.class)
            .exceptionHandling(errors -> errors
                .authenticationEntryPoint((req,res,e) -> AdminSessionFilter.error(res,401,"UNAUTHENTICATED"))
                .accessDeniedHandler((req,res,e) -> {
                    try {
                        var authentication=org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
                        var actor=authentication!=null && authentication.getPrincipal() instanceof AdminSession principal ? principal.accountId() : null;
                        service.denied(actor,req.getRemoteAddr());
                    } catch(RuntimeException ignored) { /* Bounded audit sampling; never log secrets or internal exceptions. */ }
                    AdminSessionFilter.error(res,403,"ACCESS_DENIED");
                }))
            .formLogin(config -> config.disable()).httpBasic(config -> config.disable()).logout(config -> config.disable());
        return http.build();
    }
}
