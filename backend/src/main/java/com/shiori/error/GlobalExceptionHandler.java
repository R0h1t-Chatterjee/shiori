package com.shiori.error;

import java.time.Instant;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.AuthenticationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.shiori.user.InvalidPasswordException;
import com.shiori.user.InvalidMemberTermsVersionException;
import com.shiori.user.MemberTermsUnavailableException;
import com.shiori.user.UserAlreadyExistsException;

@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(UserAlreadyExistsException.class)
    public ResponseEntity<ErrorResponse> handleDuplicateUser(
            UserAlreadyExistsException exception
    ) {
        ErrorResponse response = new ErrorResponse(
                "USER_ALREADY_EXISTS",
                "An account already exists for these details.",
                Instant.now()
        );

        return ResponseEntity
                .status(HttpStatus.CONFLICT)
                .body(response);
    }

    @ExceptionHandler(InvalidMemberTermsVersionException.class)
    public ResponseEntity<ErrorResponse> handleTermsVersion(
            InvalidMemberTermsVersionException exception
    ) {
        return error(HttpStatus.BAD_REQUEST, "TERMS_VERSION_INVALID",
                "Review the current terms and try again.");
    }

    @ExceptionHandler(MemberTermsUnavailableException.class)
    public ResponseEntity<ErrorResponse> handleTermsUnavailable(
            MemberTermsUnavailableException exception
    ) {
        return error(HttpStatus.SERVICE_UNAVAILABLE, "TERMS_UNAVAILABLE",
                "Account creation is unavailable because published terms are not configured.");
    }

    @ExceptionHandler(InvalidPasswordException.class)
    public ResponseEntity<ErrorResponse> handleInvalidPassword(
            InvalidPasswordException exception
    ) {
        ErrorResponse response = new ErrorResponse(
                "VALIDATION_ERROR",
                exception.getMessage(),
                Instant.now()
        );

        return ResponseEntity
                .status(HttpStatus.BAD_REQUEST)
                .body(response);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> handleValidation(
            MethodArgumentNotValidException exception
    ) {
        String message = exception
                .getBindingResult()
                .getFieldErrors()
                .stream()
                .findFirst()
                .map(error -> error.getField() + ": " + error.getDefaultMessage())
                .orElse("Request validation failed");

        ErrorResponse response = new ErrorResponse(
                "VALIDATION_ERROR",
                message,
                Instant.now()
        );

        return ResponseEntity
                .status(HttpStatus.BAD_REQUEST)
                .body(response);
    }

    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<ErrorResponse> handleAuthenticationFailure(
            AuthenticationException exception
    ) {
        return error(HttpStatus.UNAUTHORIZED, "AUTHENTICATION_FAILED",
                "Email or password was not accepted.");
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ErrorResponse> handleUnreadableRequest(
            HttpMessageNotReadableException exception
    ) {
        return error(HttpStatus.BAD_REQUEST, "INVALID_REQUEST",
                "The request could not be read.");
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ErrorResponse> handlePersistenceFailure(
            DataIntegrityViolationException exception
    ) {
        return error(HttpStatus.INTERNAL_SERVER_ERROR, "REQUEST_FAILED",
                "The request could not be completed.");
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> handleUnexpectedFailure(Exception exception) {
        return error(HttpStatus.INTERNAL_SERVER_ERROR, "REQUEST_FAILED",
                "The request could not be completed.");
    }

    private ResponseEntity<ErrorResponse> error(
            HttpStatus status,
            String code,
            String message
    ) {
        return ResponseEntity.status(status)
                .body(new ErrorResponse(code, message, Instant.now()));
    }
}
