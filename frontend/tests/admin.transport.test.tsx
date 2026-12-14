/** Isolated HTTP fixtures and static semantics; never a production authentication adapter. */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import AdminAuth from "../src/features/admin/AdminAuth";
import AdminRoute from "../src/features/admin/AdminRoute";
import { administratorIdValid, adminSession, createAdminAdapter } from "../src/features/admin/admin.service";
const session={status:"AUTHENTICATED",accountId:"isolated-test",administratorId:"SA@Abcdef123!xyz",displayName:"Fixture",category:"SUPER_ADMIN",authenticatedAt:"2026-12-11T04:00:00Z",mfaAt:"2026-12-11T04:00:00Z",expiresAt:"2100-01-01T00:00:00Z"};
const response=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{"Content-Type":"application/json"}});
const fresh=()=>new AbortController().signal;
describe("ADMIN dedicated real-transport boundary",()=>{
  test("ID validation preserves case/symbols and independent suffix composition",()=>{
    for(const id of ["SA@Ab1!short","MD@Abcdef123!xyz"])expect(administratorIdValid(id)).toBe(true);
    for(const id of ["sa@Ab1!short","SA@abcdefghijkl!","SA@Abcdef12345?","a@example.com"])expect(administratorIdValid(id)).toBe(false);
  });
  test("login sends exact ID/category JSON and approved CSRF header, never URL credentials",async()=>{
    const calls:{url:string;init?:RequestInit}[]=[];
    const adapter=createAdminAdapter((async(url,init)=>{
      calls.push({url:String(url),...(init?{init}:{})});
      return String(url).endsWith("/csrf")?response({headerName:"X-ADMIN-CSRF",token:"masked-token"}):response({status:"MFA_REQUIRED",challengeId:"opaque",expiresAt:"2100-01-01T00:00:00Z"});
    }) as typeof fetch);
    const id="MD@Abcdef123!xyz";
    expect((await adapter.login(id,"password fixture","MODERATOR",fresh())).status).toBe("MFA_REQUIRED");
    expect(calls.map(v=>v.url)).toEqual(["/api/admin/auth/csrf","/api/admin/auth/login"]);
    expect(JSON.parse(calls[1]!.init!.body as string)).toEqual({administratorId:id,password:"password fixture",category:"MODERATOR"});
    expect(calls[1]!.init!.headers).toMatchObject({"X-ADMIN-CSRF":"masked-token"});
    expect(calls[1]!.init!.credentials).toBe("same-origin");
    expect(calls.every(v=>!v.url.includes(id)&&!v.url.includes("password"))).toBe(true);
  });
  test("unavailable CSRF/incorrect header cannot dispatch credentials",async()=>{
    let count=0;
    const adapter=createAdminAdapter((async()=>{count++;return response({headerName:"Untrusted-Header",token:"x"});}) as typeof fetch);
    await expect(adapter.login("SA@Ab1!short","password","SUPER_ADMIN",fresh())).rejects.toThrow();expect(count).toBe(1);
  });
  test("cancelled CSRF cannot dispatch a stale credential request",async()=>{
    const controller=new AbortController();let release!:(response:Response)=>void,count=0;
    const adapter=createAdminAdapter((async()=>{count++;return await new Promise<Response>(r=>{release=r;});}) as typeof fetch);
    const pending=adapter.login("SA@Ab1!short","fixture","SUPER_ADMIN",controller.signal);
    controller.abort();release(response({headerName:"X-ADMIN-CSRF",token:"x"}));
    await expect(pending).rejects.toThrow();expect(count).toBe(1);
  });
  test("session parsing rejects members, legacy roles and incomplete MFA",()=>{
    expect(adminSession(session).category).toBe("SUPER_ADMIN");
    for(const value of [{...session,category:"ADMIN"},{...session,category:"USER"},{...session,status:"MFA_REQUIRED"},{...session,mfaAt:null},null])expect(()=>adminSession(value)).toThrow();
  });
  test.each([["INVALID_CODE",401],["INVALID_CHALLENGE",401],["RATE_LIMITED",429],["UNAVAILABLE",503]] as const)("explicit %s failure never returns success",async(code,status)=>{
    const adapter=createAdminAdapter((async(url)=>String(url).endsWith("/csrf")?response({headerName:"X-ADMIN-CSRF",token:"x"}):response({status:code},status)) as typeof fetch);
    await expect(adapter.verify("challenge","123456",fresh())).rejects.toMatchObject({code});
  });
  test("logout needs acknowledgement and confirms no remaining admin session",async()=>{
    const adapter=createAdminAdapter((async(url)=>String(url).endsWith("/csrf")?response({headerName:"X-ADMIN-CSRF",token:"x"}):String(url).endsWith("/logout")?new Response(null,{status:204}):response(session)) as typeof fetch);
    await expect(adapter.logout(fresh())).rejects.toThrow();
    const signedOut=createAdminAdapter((async(url)=>String(url).endsWith("/csrf")?response({headerName:"X-ADMIN-CSRF",token:"x"}):String(url).endsWith("/logout")?new Response(null,{status:204}):response({status:"UNAUTHENTICATED"},401)) as typeof fetch);
    await signedOut.logout(fresh());
  });
  test("admin markup uses category/text ID, no email/public registration; Admin dashboard starts unprivileged",()=>{
    const html=renderToStaticMarkup(<MemoryRouter initialEntries={["/admin/login"]}><AdminAuth active reduced onCategory={()=>{}}/></MemoryRouter>);
    expect(html).toContain('name="administratorId"');expect(html).toContain('type="text"');expect(html).toContain('autoCapitalize="none"');
    expect(html).toContain('aria-label="Administrative category"');expect(html).toContain("Super Admin");expect(html).toContain("Moderator");
    expect(html).not.toContain('type="email"');expect(html).not.toContain("Create account");expect(html).not.toContain("Continue with Google");
    const room=renderToStaticMarkup(<MemoryRouter><AdminRoute/></MemoryRouter>);
    expect(room).toContain("Verifying the administrative server session");expect(room).not.toContain("Authenticated with server-verified MFA");
  });
});
