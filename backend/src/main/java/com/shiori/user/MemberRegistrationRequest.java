
package com.shiori.user;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record MemberRegistrationRequest(

        @NotBlank
        @Size(max = 100)
        String fullName,

        @NotBlank
        @Email
        @Size(max = 254)
        String email,

        @NotNull
        String password,

        @NotNull
        Boolean acceptedTerms,

        @NotBlank
        @Size(max = 64)
        String termsVersion

) {

    public MemberRegistrationRequest {
        if (fullName != null) fullName = fullName.trim();
        if (email != null) email = email.trim();
        if (termsVersion != null) termsVersion = termsVersion.trim();
    }

    @AssertTrue(
        message = "Password must contain at least 8 Unicode "
                + "characters and at most 72 UTF-8 bytes"
    )
    public boolean isPasswordPolicyValid() {
        return MemberPasswordPolicy.isValid(password);
    }

    @AssertTrue(message = "Terms acceptance is required")
    public boolean isTermsAccepted() {
        return Boolean.TRUE.equals(acceptedTerms);
    }

    @Override
    public String toString() {
        return "MemberRegistrationRequest[REDACTED]";
    }
}
