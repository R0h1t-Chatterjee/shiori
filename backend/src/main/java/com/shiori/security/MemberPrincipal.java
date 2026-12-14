package com.shiori.security;

import java.util.Collection;
import java.util.List;

import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import com.shiori.user.AccountStatus;
import com.shiori.user.User;

/** Authenticated member identity keyed by immutable database ID, not email. */
public final class MemberPrincipal implements UserDetails {

    private final Long userId;
    private final String passwordHash;
    private final AccountStatus status;

    public MemberPrincipal(User user) {
        this.userId = user.getId();
        this.passwordHash = user.getPasswordHash();
        this.status = user.getStatus();
    }

    public Long userId() {
        return userId;
    }

    @Override
    public String getUsername() {
        return Long.toString(userId);
    }

    @Override
    public String getPassword() {
        return passwordHash;
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority("ROLE_USER"));
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return true;
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return status == AccountStatus.ACTIVE;
    }
}
