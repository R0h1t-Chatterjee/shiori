package com.shiori.admin;

import java.security.SecureRandom;
import java.util.Base64;
import java.util.regex.Pattern;

/** Identifiers are not credentials. Rejection sampling is uniform over valid suffixes. */
public final class AdminIdentity {
    public enum Category { SUPER_ADMIN, MODERATOR }
    public enum Status { PENDING_ENROLLMENT, ACTIVE, SUSPENDED, REVOKED }
    private static final char[] ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789@#$%&*!_-".toCharArray();
    private static final Pattern FORMAT = Pattern.compile("(?:SA@|MD@)[A-Za-z0-9@#$%&*!_\\-]{9,13}");
    private final SecureRandom random;
    public AdminIdentity() { this(new SecureRandom()); }
    AdminIdentity(SecureRandom random) { this.random = random; }
    public String generate(Category category) {
        for (int attempt = 0; attempt < 128; attempt++) {
            StringBuilder suffix = new StringBuilder();
            for (int i = 0; i < 13; i++) suffix.append(ALPHABET[random.nextInt(ALPHABET.length)]);
            String id = (category == Category.SUPER_ADMIN ? "SA@" : "MD@") + suffix;
            if (valid(id)) return id;
        }
        throw new IllegalStateException("Secure identifier generation unavailable");
    }
    public static boolean valid(String id) {
        if (id == null || !FORMAT.matcher(id).matches()) return false;
        String suffix = id.substring(3);
        return suffix.matches(".*[A-Z].*") && suffix.matches(".*[a-z].*") && suffix.matches(".*[0-9].*") && suffix.matches(".*[@#$%&*!_\\-].*");
    }
    public String token() { byte[] bytes = new byte[32]; random.nextBytes(bytes); return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes); }
}
