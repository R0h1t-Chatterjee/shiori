package com.shiori.identity.dto;

import java.time.Instant;

import com.shiori.identity.AccountStatus;
import com.shiori.identity.Role;

public record UserResponse(
    Long id,
    String username,
    String email,
    Role role,
    AccountStatus status,
    Instant createdAt
) {
}
