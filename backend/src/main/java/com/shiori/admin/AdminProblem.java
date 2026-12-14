package com.shiori.admin;

public final class AdminProblem extends RuntimeException {
    public final int status;
    public final String code;
    public AdminProblem(int status, String code) {
        super("Administrative request could not be completed."); this.status = status; this.code = code;
    }
    public static AdminProblem credentials() { return new AdminProblem(401, "INVALID_CREDENTIALS"); }
    public static AdminProblem challenge() { return new AdminProblem(401, "INVALID_CHALLENGE"); }
    public static AdminProblem denied() { return new AdminProblem(403, "ACCESS_DENIED"); }
}
