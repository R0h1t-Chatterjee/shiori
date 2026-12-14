package com.shiori.security;

import java.io.IOException;

import org.springframework.http.MediaType;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import com.shiori.user.AccountStatus;
import com.shiori.user.Role;
import com.shiori.user.User;
import com.shiori.user.UserRepository;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

/** Revalidates member identity and status against the database on each request. */
public final class MemberSessionFilter extends OncePerRequestFilter {

    private final UserRepository users;
    public MemberSessionFilter(UserRepository users) {
        this.users = users;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || authentication instanceof AnonymousAuthenticationToken) {
            filterChain.doFilter(request, response);
            return;
        }

        if (!(authentication.getPrincipal() instanceof MemberPrincipal principal)) {
            invalidate(request, response);
            return;
        }

        User current = users.findById(principal.userId()).orElse(null);
        if (current == null || current.getRole() != Role.USER
                || current.getStatus() != AccountStatus.ACTIVE) {
            invalidate(request, response);
            return;
        }

        filterChain.doFilter(request, response);
    }

    private void invalidate(HttpServletRequest request, HttpServletResponse response)
            throws IOException {
        SecurityContextHolder.clearContext();
        HttpSession session = request.getSession(false);
        if (session != null) session.invalidate();
        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setHeader("Cache-Control", "no-store");
        response.getWriter().write("{\"code\":\"SESSION_INVALID\",\"message\":\"Your session is no longer valid. Please sign in again.\"}");
    }
}
