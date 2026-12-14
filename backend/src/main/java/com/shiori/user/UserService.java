package com.shiori.user;

import java.util.Locale;
import java.sql.SQLException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService {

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
    public User registerMember(MemberRegistrationRequest request) {
        MemberPasswordPolicy.validate(request.password());
        String termsVersion = request.termsVersion();
        memberTermsService.requireCurrentVersion(termsVersion);
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByNormalizedEmail(email)) {
            throw new UserAlreadyExistsException("Email is already registered");
        }
        User user = User.newMember(
                request.fullName().trim(),
                email,
                passwordEncoder.encode(request.password()));
        try {
            User saved = userRepository.saveAndFlush(user);
            memberTermsService.recordAcceptance(saved.getId(), termsVersion);
            return saved;
        } catch (DataIntegrityViolationException exception) {
            if (isEmailUniqueViolation(exception)) {
                throw new UserAlreadyExistsException("An account already exists for these details");
            }
            throw exception;
        }
    }

    private boolean isEmailUniqueViolation(DataIntegrityViolationException exception) {
        for (Throwable cause = exception; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLException sql
                    && "23505".equals(sql.getSQLState())) {
                return true;
            }
        }
        return false;
    }
}
