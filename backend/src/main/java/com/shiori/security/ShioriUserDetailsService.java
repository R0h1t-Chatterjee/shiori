package com.shiori.security;

import java.util.Locale;

import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import com.shiori.user.Role;
import com.shiori.user.User;
import com.shiori.user.UserRepository;

@Service
public class ShioriUserDetailsService implements UserDetailsService {

    private final UserRepository userRepository;

    public ShioriUserDetailsService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    public UserDetails loadUserByUsername(String usernameOrEmail)
            throws UsernameNotFoundException {

        String email = usernameOrEmail.trim().toLowerCase(Locale.ROOT);

        User user = userRepository.findByNormalizedEmail(email)
                .orElseThrow(() -> new UsernameNotFoundException(
                        "Invalid email or password"
                ));

        if (user.getRole() != Role.USER) {
            throw new UsernameNotFoundException("Invalid email or password");
        }

        return new MemberPrincipal(user);
    }
}
