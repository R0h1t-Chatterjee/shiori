package com.shiori.admin;

import java.io.Console;
import java.time.Clock;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.transaction.support.TransactionTemplate;

/** Explicit console program, never an application-startup bean or public endpoint. No migrations run here. */
public final class AdminProvisioning {
    private AdminProvisioning() {}
    public static void main(String[] args) {
        Console console=System.console();
        if(console==null || args.length!=1 || !(args[0].equals("bootstrap") || args[0].equals("offline-recover")))
            throw new IllegalStateException("Use an interactive terminal and an explicit provisioning action");
        if(!"true".equals(configured("ADMIN_PROVISIONING_ENABLED","SENTINEL_PROVISIONING_ENABLED","false"))) throw new IllegalStateException("Explicit provisioning is disabled");
        String url=required("DB_URL");
        if(!url.startsWith("jdbc:postgresql://") || url.matches("(?i).*[?&](password|user)=.*") || url.contains("@")) throw new IllegalStateException("Use a PostgreSQL JDBC URL without embedded credentials");
        var datasource=new DriverManagerDataSource(url,required("DB_USERNAME"),required("DB_PASSWORD"));
        var store=new AdminStore(new JdbcTemplate(datasource),new TransactionTemplate(new DataSourceTransactionManager(datasource)));
        var crypto=AdminCrypto.configured(required("ADMIN_TOTP_KEY","SENTINEL_TOTP_KEY"),configured("ADMIN_TOTP_KEY_VERSION","SENTINEL_TOTP_KEY_VERSION","v1"));
        var service=new AdminService(store,crypto,new AdminIdentity(),new BCryptPasswordEncoder(12),Clock.systemUTC(),true,900,28800);
        AdminService.Invitation invitation;
        if(args[0].equals("bootstrap")) {
            invitation=service.bootstrap(console.readLine("Initial Super Admin display name: "));
        } else {
            if(!"true".equals(configured("ADMIN_OFFLINE_RECOVERY_ENABLED","SENTINEL_OFFLINE_RECOVERY_ENABLED","false"))) throw new IllegalStateException("Offline recovery is disabled");
            String id=console.readLine("Exact Super Admin ID: ");
            if(!"RESET MFA AND REVOKE SESSIONS".equals(console.readLine("Type RESET MFA AND REVOKE SESSIONS to confirm: "))) throw new IllegalStateException("Cancelled");
            invitation=service.offlineRecover(id);
        }
        console.printf("Administrator ID: %s%nOne-time enrollment token: %s%nExpires: %s%n",invitation.administratorId(),invitation.invitationToken(),invitation.expiresAt());
        console.printf("Deliver directly through an approved private channel. No email was sent. Enrollment is mandatory.%n");
    }
    private static String required(String key) {
        String value=System.getenv(key);
        if(value==null || value.isBlank()) throw new IllegalStateException("Missing required configuration: "+key);
        return value;
    }
    private static String required(String key,String legacyKey) {
        String value=configured(key,legacyKey,"");
        if(value.isBlank()) throw new IllegalStateException("Missing required configuration: "+key);
        return value;
    }
    private static String configured(String key,String legacyKey,String fallback) {
        String value=System.getenv(key);
        if(value==null || value.isBlank()) value=System.getenv(legacyKey);
        return value==null || value.isBlank()?fallback:value;
    }
}
