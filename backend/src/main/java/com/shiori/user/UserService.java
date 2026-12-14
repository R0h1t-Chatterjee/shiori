package com.shiori.user;

import java.nio.charset.StandardCharsets;
import java.util.Locale;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService {

    private static final int MAX_PASSWORD_BYTES = 72;

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public UserService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional
    public User register(RegistrationRequest request) {
        String username = request.getUsername().trim();
        String email = request.getEmail().trim().toLowerCase(Locale.ROOT);

        int passwordBytes = request.getPassword()
                .getBytes(StandardCharsets.UTF_8)
                .length;

        if (passwordBytes > MAX_PASSWORD_BYTES) {
            throw new InvalidPasswordException(
                    "Password must be 72 UTF-8 bytes or fewer"
            );
        }

        if (userRepository.existsByUsername(username)) {
            throw new UserAlreadyExistsException(
                    "Username is already registered"
            );
        }

        if (userRepository.existsByEmail(email)) {
            throw new UserAlreadyExistsException(
                    "Email is already registered"
            );
        }

        String passwordHash
                = passwordEncoder.encode(request.getPassword());

        User user = new User(username, email, passwordHash);

        return userRepository.save(user);
    }
}
