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
    private final MemberTermsService memberTermsService;

    public UserService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            MemberTermsService memberTermsService
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.memberTermsService = memberTermsService;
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

    @Transactional
    public User registerMember(MemberRegistrationRequest request) {
        MemberPasswordPolicy.validate(request.password());
        String termsVersion = memberTermsService.currentVersion();
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByEmail(email)) {
            throw new UserAlreadyExistsException("Email is already registered");
        }
        User user = User.newMember(
                request.fullName().trim(),
                email,
                passwordEncoder.encode(request.password()));
        User saved = userRepository.save(user);
        memberTermsService.recordAcceptance(saved.getId(), termsVersion);
        return saved;
    }
}
