package com.shiori.admin;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Map;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** RFC6238 HMAC-SHA1, 30s/6 digits; AES-256-GCM with account/version AAD. */
public final class AdminCrypto {
    private final SecureRandom random = new SecureRandom();
    private final Map<String, byte[]> keys;
    private final String activeVersion;
    public AdminCrypto(Map<String, byte[]> keys, String activeVersion) {
        if (!activeVersion.matches("[A-Za-z0-9_.-]{1,40}")) throw new IllegalStateException("Invalid ADMIN encryption configuration");
        this.keys = Map.copyOf(keys); this.activeVersion = activeVersion;
        if (!keys.isEmpty() && (!keys.containsKey(activeVersion) || keys.values().stream().anyMatch(k -> k.length != 32)))
            throw new IllegalStateException("Invalid ADMIN encryption configuration");
    }
    public static AdminCrypto configured(String encoded, String version) {
        try { return new AdminCrypto(encoded.isBlank() ? Map.of() : Map.of(version, Base64.getDecoder().decode(encoded)), version); }
        catch (IllegalArgumentException e) { throw new IllegalStateException("Invalid ADMIN encryption configuration"); }
    }
    public boolean available() { return keys.containsKey(activeVersion); }
    public String version() { return activeVersion; }
    public byte[] seed() { byte[] seed = new byte[20]; random.nextBytes(seed); return seed; }
    public String encrypt(byte[] seed, String account) {
        String version=activeVersion;
        if (!available()) throw new IllegalStateException("ADMIN encryption unavailable");
        try {
            byte[] nonce = new byte[12]; random.nextBytes(nonce);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(keys.get(version), "AES"), new GCMParameterSpec(128, nonce));
            cipher.updateAAD((account + ":" + version).getBytes(StandardCharsets.UTF_8));
            byte[] ciphertext = cipher.doFinal(seed);
            return Base64.getEncoder().encodeToString(ByteBuffer.allocate(nonce.length + ciphertext.length).put(nonce).put(ciphertext).array());
        } catch (GeneralSecurityException e) { throw new IllegalStateException("ADMIN encryption unavailable"); }
    }
    public byte[] decrypt(String encrypted, String version, String account) {
        if (!keys.containsKey(version)) throw new IllegalStateException("ADMIN encryption unavailable");
        try {
            byte[] bytes = Base64.getDecoder().decode(encrypted);
            if (bytes.length < 29) throw new GeneralSecurityException();
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(keys.get(version), "AES"), new GCMParameterSpec(128, Arrays.copyOf(bytes, 12)));
            cipher.updateAAD((account + ":" + version).getBytes(StandardCharsets.UTF_8));
            return cipher.doFinal(Arrays.copyOfRange(bytes, 12, bytes.length));
        } catch (GeneralSecurityException | IllegalArgumentException e) { throw new IllegalStateException("ADMIN encryption unavailable"); }
    }
    public static String digest(String value) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); }
        catch (GeneralSecurityException e) { throw new IllegalStateException(e); }
    }
    public static String otp(byte[] seed, long step, int digits, String algorithm) {
        try {
            Mac mac = Mac.getInstance(algorithm); mac.init(new SecretKeySpec(seed, algorithm));
            byte[] hash = mac.doFinal(ByteBuffer.allocate(8).putLong(step).array());
            int o = hash[hash.length - 1] & 15;
            int binary = ((hash[o] & 127) << 24) | ((hash[o+1] & 255) << 16) | ((hash[o+2] & 255) << 8) | (hash[o+3] & 255);
            int divisor = digits == 8 ? 100_000_000 : 1_000_000;
            return String.format(java.util.Locale.ROOT, "%0" + digits + "d", binary % divisor);
        } catch (GeneralSecurityException e) { throw new IllegalStateException("TOTP unavailable"); }
    }
    public static long verify(byte[] seed, String code, long epochSeconds, long lastAccepted) {
        if (code == null || !code.matches("[0-9]{6}")) return -1;
        long current = epochSeconds / 30;
        for (long step = current - 1; step <= current + 1; step++) {
            boolean match = MessageDigest.isEqual(otp(seed, step, 6, "HmacSHA1").getBytes(StandardCharsets.US_ASCII), code.getBytes(StandardCharsets.US_ASCII));
            if (match && step > lastAccepted) return step;
        }
        return -1;
    }
    public static String base32(byte[] bytes) {
        String alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; StringBuilder result = new StringBuilder();
        int buffer = 0, bits = 0;
        for (byte value : bytes) { buffer = (buffer << 8) | (value & 255); bits += 8; while (bits >= 5) { bits -= 5; result.append(alphabet.charAt((buffer >> bits) & 31)); } }
        if (bits > 0) result.append(alphabet.charAt((buffer << (5 - bits)) & 31));
        return result.toString();
    }
}
