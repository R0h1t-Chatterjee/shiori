package com.shiori.user;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verifyNoInteractions;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private MemberTermsService memberTermsService;

    @InjectMocks
    private UserService userService;

    @Test
    void rejectsInvalidMemberPasswordBeforeDatabaseOrTermsAccess() {
        MemberRegistrationRequest request = new MemberRegistrationRequest(
                "Example Member",
                "unicode@example.com",
                "é".repeat(37),
                true,
                "test-terms-v1");

        InvalidPasswordException exception = assertThrows(
                InvalidPasswordException.class,
                () -> userService.registerMember(request)
        );

        assertEquals("Password must contain at least 8 Unicode characters and at most 72 UTF-8 bytes",
                exception.getMessage());

        verifyNoInteractions(userRepository, passwordEncoder, memberTermsService);
    }
}
