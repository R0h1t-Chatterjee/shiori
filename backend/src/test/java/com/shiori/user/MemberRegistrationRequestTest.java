
package com.shiori.user;

import static org.junit.jupiter.api.Assertions.*;

import jakarta.validation.Validation;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.Test;

class MemberRegistrationRequestTest {

    @Test
    void acceptsEightCodePoints() {
        assertTrue(MemberPasswordPolicy.isValid("abcdefgh"));
    }

    @Test
    void rejectsSevenCodePoints() {
        assertFalse(MemberPasswordPolicy.isValid("abcdefg"));
    }

    @Test
    void countsUnicodeCodePointsCorrectly() {
        assertFalse(MemberPasswordPolicy.isValid("😀".repeat(4)));
        assertTrue(MemberPasswordPolicy.isValid("😀".repeat(8)));
    }

    @Test
    void enforcesBcryptByteLimit() {
        assertTrue(MemberPasswordPolicy.isValid("a".repeat(72)));
        assertFalse(MemberPasswordPolicy.isValid("a".repeat(73)));
        assertTrue(MemberPasswordPolicy.isValid("é".repeat(36)));
        assertFalse(MemberPasswordPolicy.isValid("é".repeat(37)));
    }

    @Test
    void rejectsInvalidUnicodeAndEmptyPasswords() {
        assertFalse(MemberPasswordPolicy.isValid(null));
        assertFalse(MemberPasswordPolicy.isValid(""));
        assertFalse(MemberPasswordPolicy.isValid("abcdefg\uD800"));
    }

    @Test
    void doesNotRequireCharacterComposition() {
        assertTrue(MemberPasswordPolicy.isValid("aaaaaaaa"));
    }

    @Test
    void servicePolicyRejectsInvalidPassword() {
        assertThrows(
                InvalidPasswordException.class,
                () -> MemberPasswordPolicy.validate("short")
        );
    }

    @Test
    void acceptsValidRegistrationRequest() {
        try (ValidatorFactory factory =
                Validation.buildDefaultValidatorFactory()) {

            var request = new MemberRegistrationRequest(
                    "Example Member",
                    "member@example.test",
                    "abcdefgh",
                    true,
                    "test-terms-v1"
            );

            assertTrue(
                    factory.getValidator()
                            .validate(request)
                            .isEmpty()
            );
        }
    }

    @Test
    void rejectsInvalidRegistrationRequest() {
        try (ValidatorFactory factory =
                Validation.buildDefaultValidatorFactory()) {

            var request = new MemberRegistrationRequest(
                    " ",
                    "invalid-email",
                    "short",
                    false,
                    ""
            );

            assertEquals(
                    5,
                    factory.getValidator()
                            .validate(request)
                            .size()
            );
        }
    }

    @Test
    void redactsCredentialsFromLogs() {
        var request = new MemberRegistrationRequest(
                "Example Member",
                "member@example.test",
                "private-password",
                true,
                "test-terms-v1"
        );

        assertFalse(
                request.toString().contains("private-password")
        );

        assertFalse(
                request.toString().contains("member@example.test")
        );
    }
}
