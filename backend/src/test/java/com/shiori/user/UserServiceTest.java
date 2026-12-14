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

    @InjectMocks
    private UserService userService;

    @Test
    void rejectsPasswordLongerThan72Utf8BytesBeforeHashing() {
        RegistrationRequest request = new RegistrationRequest();
        request.setUsername("unicode_user");
        request.setEmail("unicode@example.com");
        request.setPassword("é".repeat(37));

        InvalidPasswordException exception = assertThrows(
                InvalidPasswordException.class,
                () -> userService.register(request)
        );

        assertEquals(
                "Password must be 72 UTF-8 bytes or fewer",
                exception.getMessage()
        );

        verifyNoInteractions(userRepository, passwordEncoder);
    }
}
