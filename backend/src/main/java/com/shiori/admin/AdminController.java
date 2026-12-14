package com.shiori.admin;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import com.shiori.admin.AdminIdentity.Category;
import com.shiori.admin.AdminIdentity.Status;

@RestController
@RequestMapping("/api/admin")
public class AdminController {
    public record Login(@NotBlank @Size(max=16) String administratorId,@NotNull @Size(max=256) String password,@NotNull Category category) { @Override public String toString(){return "Login[REDACTED]";} }
    public record Verification(@NotBlank @Size(max=64) String challengeId,@NotNull @Size(max=16) String code) { @Override public String toString(){return "Verification[REDACTED]";} }
    public record Cancellation(@NotBlank @Size(max=64) String challengeId) { @Override public String toString(){return "Cancellation[REDACTED]";} }
    public record Enroll(@NotBlank @Size(max=64) String invitationToken,@NotNull @Size(max=256) String password) { @Override public String toString(){return "Enroll[REDACTED]";} }
    public record Recovery(@NotBlank @Size(max=16) String administratorId,@NotNull @Size(max=256) String password,@NotBlank @Size(max=64) String recoveryCode) { @Override public String toString(){return "Recovery[REDACTED]";} }
    public record Reauth(@NotNull @Size(max=256) String password,@NotNull @Size(max=16) String code) { @Override public String toString(){return "Reauth[REDACTED]";} }
    public record Password(@NotNull @Size(max=256) String password) { @Override public String toString(){return "Password[REDACTED]";} }
    public record Provision(@NotNull Category category,@NotBlank @Size(max=100) String displayName) {}
    public record ChangeStatus(@NotNull UUID accountId,@NotNull Status status) {}
    public record Target(@NotNull UUID accountId) {}
    private final AdminService service;
    private final boolean secure;
    public AdminController(AdminService service,@Value("${shiori.admin.secure-cookie:true}") boolean secure,Environment env) {
        this.service=service; this.secure=secure;
        if(!secure && !"127.0.0.1".equals(env.getProperty("server.address"))) throw new IllegalStateException("Insecure ADMIN cookie is only allowed on explicit loopback binding");
    }
    private String context(HttpServletRequest req) {
        var session=req.getSession(true);
        synchronized(session) {
            Object binding=session.getAttribute("ADMIN_BROWSER_BINDING");
            if(!(binding instanceof String)) { binding=new AdminIdentity().token(); session.setAttribute("ADMIN_BROWSER_BINDING",binding); }
            return (String)binding;
        }
    }
    private String source(HttpServletRequest req) { return req.getRemoteAddr(); } // Never trust caller-supplied forwarded headers.
    private void cookie(HttpServletResponse response,String value,long maxAge) {
        response.addHeader("Set-Cookie",ResponseCookie.from(AdminSessionFilter.COOKIE,value).httpOnly(true).secure(secure).sameSite("Strict").path("/api/admin").maxAge(maxAge).build().toString());
    }
    @GetMapping("/auth/csrf") public Map<String,String> csrf(CsrfToken token) {
        service.requireAvailable(); return Map.of("headerName",token.getHeaderName(),"token",token.getToken());
    }
    @PostMapping("/auth/login") public AdminService.Challenge login(@Valid @RequestBody Login body,HttpServletRequest req) {
        return service.login(body.administratorId(),body.password(),body.category(),context(req),source(req));
    }
    @PostMapping("/auth/mfa/verify") public AdminSession.View verify(@Valid @RequestBody Verification body,HttpServletRequest req,HttpServletResponse res) {
        var result=service.verify(body.challengeId(),context(req),body.code(),source(req));
        if(req.getSession(false)!=null) req.changeSessionId();
        req.getSession().removeAttribute("ADMIN_CSRF");
        cookie(res,result.token(),-1); return result.session().view();
    }
    @PostMapping("/auth/mfa/cancel") public ResponseEntity<Void> cancel(@Valid @RequestBody Cancellation body,HttpServletRequest req) {
        service.cancel(body.challengeId(),context(req)); return ResponseEntity.noContent().build();
    }
    @GetMapping("/auth/session") public AdminSession.View session(@AuthenticationPrincipal AdminSession session) { return session.view(); }
    @PostMapping("/auth/logout") public ResponseEntity<Void> logout(HttpServletRequest req,HttpServletResponse res) {
        service.logout(AdminSessionFilter.cookie(req),context(req));
        req.getSession().removeAttribute("ADMIN_CSRF");
        req.getSession().removeAttribute("ADMIN_BROWSER_BINDING");
        cookie(res,"",0); return ResponseEntity.noContent().build();
    }
    @PostMapping("/auth/enrollment/start") public AdminService.Enrollment enroll(@Valid @RequestBody Enroll body,HttpServletRequest req) {
        return service.startEnrollment(body.invitationToken(),body.password(),context(req),source(req));
    }
    @PostMapping("/auth/enrollment/verify") public AdminService.Enrolled enrollVerify(@Valid @RequestBody Verification body,HttpServletRequest req) {
        return service.finishEnrollment(body.challengeId(),context(req),body.code(),source(req));
    }
    @PostMapping("/auth/recovery") public AdminService.Invitation recovery(@Valid @RequestBody Recovery body,HttpServletRequest req) {
        return service.recover(body.administratorId(),body.password(),body.recoveryCode(),context(req),source(req));
    }
    @PostMapping("/auth/reauthenticate") @PreAuthorize("hasAnyAuthority('ADMIN_SUPER_ADMIN','ADMIN_MODERATOR')")
    public Map<String,String> reauth(@AuthenticationPrincipal AdminSession session,@Valid @RequestBody Reauth body) {
        service.reauthenticate(session,body.password(),body.code()); return Map.of("status","VERIFIED");
    }
    @PostMapping("/auth/recovery-codes") @PreAuthorize("hasAnyAuthority('ADMIN_SUPER_ADMIN','ADMIN_MODERATOR')")
    public Map<String,List<String>> recoveryCodes(@AuthenticationPrincipal AdminSession session) { return Map.of("recoveryCodes",service.regenerateRecovery(session)); }
    @PostMapping("/auth/password") @PreAuthorize("hasAnyAuthority('ADMIN_SUPER_ADMIN','ADMIN_MODERATOR')")
    public Map<String,String> password(@AuthenticationPrincipal AdminSession session,@Valid @RequestBody Password body,HttpServletResponse res) {
        service.changePassword(session,body.password()); cookie(res,"",0); return Map.of("status","SIGNED_OUT");
    }
    @GetMapping("/dashboard") public Map<String,Object> adminDashboard(@AuthenticationPrincipal AdminSession session) {
        List<String> capabilities=session.category()==Category.SUPER_ADMIN
                ? List.of("ADMINISTRATOR_PROVISIONING","SECURITY_AUDIT","MEMBER_MANAGEMENT_BOUNDARY","MODERATION_BOUNDARY","PLATFORM_CONFIGURATION_BOUNDARY")
                : List.of("MODERATION_BOUNDARY","REPORT_HANDLING_BOUNDARY");
        return Map.of("session",session.view(),"capabilities",capabilities);
    }
    @PostMapping("/identities") @PreAuthorize("hasAuthority('ADMIN_SUPER_ADMIN')")
    public AdminService.Invitation provision(@AuthenticationPrincipal AdminSession session,@Valid @RequestBody Provision body) {
        return service.provision(session,body.category(),body.displayName());
    }
    @PostMapping("/identities/invitation") @PreAuthorize("hasAuthority('ADMIN_SUPER_ADMIN')")
    public AdminService.Invitation reinvite(@AuthenticationPrincipal AdminSession session,@Valid @RequestBody Target body) { return service.reinvite(session,body.accountId()); }
    @PostMapping("/identities/status") @PreAuthorize("hasAuthority('ADMIN_SUPER_ADMIN')")
    public Map<String,String> status(@AuthenticationPrincipal AdminSession session,@Valid @RequestBody ChangeStatus body) {
        service.status(session,body.accountId(),body.status()); return Map.of("status","UPDATED");
    }
    @GetMapping("/security/audit") @PreAuthorize("hasAuthority('ADMIN_SUPER_ADMIN')")
    public List<Map<String,Object>> audit(@AuthenticationPrincipal AdminSession session) { return service.audit(session); }

    @ExceptionHandler(AdminProblem.class) public void failure(AdminProblem error,HttpServletResponse response) throws IOException {
        if(error.status==429) response.setHeader("Retry-After","300");
        AdminSessionFilter.error(response,error.status,error.code);
    }
}
