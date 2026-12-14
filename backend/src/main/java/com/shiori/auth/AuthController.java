package com.shiori.auth;

import java.util.Locale;

import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.shiori.security.MemberPrincipal;
import com.shiori.user.LoginRequest;
import com.shiori.user.MemberPasswordPolicy;
import com.shiori.user.MemberRegistrationRequest;
import com.shiori.user.MemberTermsService;
import com.shiori.user.Role;
import com.shiori.user.User;
import com.shiori.user.UserRepository;
import com.shiori.user.UserService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserService userService;
    private final UserRepository userRepository;
    private final MemberTermsService memberTermsService;
    private final AuthenticationManager authenticationManager;
    private final SecurityContextRepository securityContextRepository;
    private final SessionAuthenticationStrategy sessionAuthenticationStrategy;

    public AuthController(
            UserService userService,
            UserRepository userRepository,
            MemberTermsService memberTermsService,
            AuthenticationManager authenticationManager,
            SecurityContextRepository securityContextRepository,
            SessionAuthenticationStrategy sessionAuthenticationStrategy
    ) {
        this.userService = userService;
        this.userRepository = userRepository;
        this.memberTermsService = memberTermsService;
        this.authenticationManager = authenticationManager;
        this.securityContextRepository = securityContextRepository;
        this.sessionAuthenticationStrategy = sessionAuthenticationStrategy;
    }

    @GetMapping("/csrf")
    public CsrfToken csrf(CsrfToken csrfToken) {
        return csrfToken;
    }

    @GetMapping("/terms")
    public MemberTermsService.TermsDisclosure terms() {
        return memberTermsService.currentTerms();
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public void register(@Valid @RequestBody MemberRegistrationRequest request) {
        userService.registerMember(request);
    }

    @PostMapping("/login")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse
    ) {
        if (!MemberPasswordPolicy.isBcryptCompatible(request.password())) {
            throw new BadCredentialsException("Invalid email or password");
        }

        String email = request.email().trim().toLowerCase(Locale.ROOT);
        Authentication authentication = authenticationManager.authenticate(
                UsernamePasswordAuthenticationToken.unauthenticated(
                        email, request.password()));

        if (!(authentication.getPrincipal() instanceof MemberPrincipal)) {
            throw new BadCredentialsException("Invalid email or password");
        }

        sessionAuthenticationStrategy.onAuthentication(
                authentication, httpRequest, httpResponse);

        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
        securityContextRepository.saveContext(context, httpRequest, httpResponse);
    }

    @GetMapping("/me")
    public MemberSessionResponse currentUser(Authentication authentication) {
        if (authentication == null
                || !(authentication.getPrincipal() instanceof MemberPrincipal principal)) {
            throw new BadCredentialsException("Member session is unavailable");
        }

        User user = userRepository.findById(principal.userId())
                .filter(current -> current.getRole() == Role.USER)
                .orElseThrow(() -> new BadCredentialsException("Member session is unavailable"));

        return new MemberSessionResponse(
                "member",
                user.getId().toString(),
                user.getRole().name(),
                user.isOnboardingComplete());
    }
}
