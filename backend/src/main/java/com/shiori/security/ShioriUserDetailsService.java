package com.shiori.security;

import java.util.Locale;

import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import com.shiori.user.AccountStatus;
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

        String identifier = usernameOrEmail.trim();

        User user = userRepository
                .findByUsername(identifier)
                .or(() -> userRepository.findByEmail(
                        identifier.toLowerCase(Locale.ROOT)
                ))
                .orElseThrow(() -> new UsernameNotFoundException(
                        "Invalid username or password"
                ));

        return org.springframework.security.core.userdetails.User
                .withUsername(user.getUsername() == null ? user.getEmail() : user.getUsername())
                .password(user.getPasswordHash())
                .roles(user.getRole().name())
                .disabled(user.getStatus() != AccountStatus.ACTIVE)
                .build();
    }
}
