package com.shiori.admin;

import java.io.IOException;
import java.util.List;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

final class AdminSessionFilter extends OncePerRequestFilter {
    static final String COOKIE = "SHIORI_ADMIN_SESSION";
    private final AdminService service;
    AdminSessionFilter(AdminService service) { this.service=service; }
    static String cookie(HttpServletRequest request) {
        if(request.getCookies()!=null) for(Cookie cookie:request.getCookies()) if(COOKIE.equals(cookie.getName())) return cookie.getValue();
        return null;
    }
    @Override protected void doFilterInternal(HttpServletRequest request,HttpServletResponse response,FilterChain chain) throws IOException,ServletException {
        response.setHeader("Cache-Control","no-store");
        response.setHeader("Pragma","no-cache");
        response.setHeader("Referrer-Policy","no-referrer");
        String token=cookie(request);
        if(token!=null) {
            try {
                AdminSession session=service.session(token);
                if(session!=null) SecurityContextHolder.getContext().setAuthentication(UsernamePasswordAuthenticationToken.authenticated(session,null,List.of(new SimpleGrantedAuthority("ADMIN_"+session.category().name()))));
            } catch(RuntimeException error) { error(response,503,"UNAVAILABLE"); return; }
        }
        chain.doFilter(request,response);
    }
    static void error(HttpServletResponse response,int status,String code) throws IOException {
        response.setStatus(status); response.setContentType("application/json"); response.setHeader("Cache-Control","no-store");
        response.getWriter().write("{\"status\":\""+code+"\",\"message\":\"Administrative request could not be completed.\"}");
    }
}
