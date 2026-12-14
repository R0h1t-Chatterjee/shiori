package com.shiori.user;

public class MemberTermsUnavailableException extends IllegalStateException {

    public MemberTermsUnavailableException() {
        super("Published member terms are unavailable");
    }
}
