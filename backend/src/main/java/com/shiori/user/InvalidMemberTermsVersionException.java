package com.shiori.user;

public class InvalidMemberTermsVersionException extends IllegalArgumentException {

    public InvalidMemberTermsVersionException() {
        super("The accepted terms version is not current");
    }
}
