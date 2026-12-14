
package com.shiori.user;

import java.nio.charset.StandardCharsets;

public final class MemberPasswordPolicy {

    public static final int MIN_CODE_POINTS = 8;
    public static final int MAX_UTF8_BYTES = 72;

    private MemberPasswordPolicy() {
    }

    public static boolean isValid(String password) {
        if (!isBcryptCompatible(password)) return false;

        int codePoints = password.codePointCount(
                0, password.length()
        );
        return codePoints >= MIN_CODE_POINTS;
    }

    public static boolean isBcryptCompatible(String password) {
        if (password == null || !StandardCharsets.UTF_8.newEncoder().canEncode(password)) {
            return false;
        }
        return password.getBytes(StandardCharsets.UTF_8).length <= MAX_UTF8_BYTES;
    }

    public static void validate(String password) {
        if (!isValid(password)) {
            throw new InvalidPasswordException(
                    "Password must contain at least 8 Unicode "
                    + "characters and at most 72 UTF-8 bytes"
            );
        }
    }
}
