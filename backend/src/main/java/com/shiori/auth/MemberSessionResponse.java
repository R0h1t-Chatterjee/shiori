package com.shiori.auth;

public record MemberSessionResponse(
        String kind,
        String userId,
        String role,
        boolean onboardingComplete
) {
}
