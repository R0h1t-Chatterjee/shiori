import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { publicAuthError } from "../auth/auth.service";
import { admin } from "./admin.service";
import AdminDashboard from "./AdminDashboard";
import "../../styles/auth.css";

/** Server-verified ADMIN route: Super Admin dashboard or restricted Moderator access. */
export default function AdminRoute() {
  const navigate=useNavigate();
  const [dashboard,setDashboard]=useState<Awaited<ReturnType<typeof admin.adminDashboard>>|null>(null);
  const [error,setError]=useState(""),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
  const [password,setPassword]=useState(""),[code,setCode]=useState("");
  const [recoveryCodes,setRecoveryCodes]=useState<string[]>([]);
  const [retry,setRetry]=useState(0);
  const action=useRef<AbortController|null>(null);
  const identity=useRef<string|null>(null);
  useEffect(()=>{
    let disposed=false,controller:AbortController|null=null,timer=0;
    const clearIdentity=()=>{
      identity.current=null;action.current?.abort();action.current=null;
      setBusy(false);setPassword("");setCode("");setRecoveryCodes([]);setNotice("");
    };
    const load=async()=>{
      controller?.abort();controller=new AbortController();const current=controller;
      try {
        const value=await admin.adminDashboard(current.signal);
        if(disposed||current.signal.aborted)return;
        if(Date.parse(value.session.expiresAt)<=Date.now()){clearIdentity();setDashboard(null);navigate("/admin/login",{replace:true});return;}
        const nextIdentity=`${value.session.accountId}:${value.session.expiresAt}`;
        if(identity.current!==nextIdentity)clearIdentity();
        identity.current=nextIdentity;
        setDashboard(value);setError("");
        window.clearTimeout(timer);timer=window.setTimeout(()=>{if(!document.hidden)void load();},Math.min(15000,Math.max(1,Date.parse(value.session.expiresAt)-Date.now())));
      }catch(e){if(disposed||current.signal.aborted)return;clearIdentity();setDashboard(null);setError(publicAuthError(e));}
    };
    const visible=()=>{if(!document.hidden)void load();};
    void load();window.addEventListener("focus",visible);document.addEventListener("visibilitychange",visible);
    return()=>{disposed=true;controller?.abort();action.current?.abort();window.clearTimeout(timer);window.removeEventListener("focus",visible);document.removeEventListener("visibilitychange",visible);};
  },[navigate,retry]);
  async function run(task:(signal:AbortSignal)=>Promise<void>) {
    if(action.current)return;const controller=new AbortController();action.current=controller;setBusy(true);setError("");setNotice("");
    try{await task(controller.signal);}catch(e){if(!controller.signal.aborted)setError(publicAuthError(e));}
    finally{if(action.current===controller){action.current=null;if(!controller.signal.aborted)setBusy(false);}}
  }
  if(dashboard?.session.category==="SUPER_ADMIN") return <AdminDashboard key={dashboard.session.accountId} session={dashboard.session} capabilities={dashboard.capabilities}/>;
  return <main className="admin-route" style={{"--prism-accent":"var(--cyan)"} as React.CSSProperties}>
    <header><Link to="/">SHIORI 栞</Link><p className="prism-eyebrow">Administrator area · restricted access</p><h1>Admin Dashboard</h1></header>
    {!dashboard?<section aria-live="polite"><p>{error||"Verifying the administrative server session…"}</p>{error&&<button className="prism-secondary" onClick={()=>setRetry(value=>value+1)}>Recheck server session</button>}<Link to="/admin/login">Return to administrative sign in</Link></section>:<>
      <section className="admin-identity"><h2>{dashboard.session.displayName}</h2><p>Moderator</p><p><code>{dashboard.session.administratorId}</code></p><p>Authenticated with server-verified MFA.</p><p className="prism-help">Absolute session expiry: {new Date(dashboard.session.expiresAt).toLocaleString()}. Idle limits also apply.</p>
        <button className="prism-secondary" disabled={busy} onClick={()=>void run(async signal=>{await admin.logout(signal);signal.throwIfAborted();setDashboard(null);navigate("/admin/login",{replace:true});})}>Logout</button>
      </section>
      <section><h2>Authorized capabilities</h2><ul>{dashboard.capabilities.map(capability=><li key={capability}>{capability.replaceAll("_"," ").toLowerCase()}</li>)}</ul><p className="prism-help">Business modules are boundaries only. No analytics or moderation activity is fabricated.</p></section>
      <details><summary>Reverify for sensitive operations</summary><form className="prism-form" onSubmit={e=>{e.preventDefault();void run(async signal=>{await admin.reauthenticate(password,code,signal);signal.throwIfAborted();setPassword("");setCode("");setNotice("Identity reverified by the server.");});}}><label className="prism-field">Password<input className="admin-input" type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.currentTarget.value)} required/></label><label className="prism-field">Fresh authenticator code<input className="admin-input" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={e=>setCode(e.currentTarget.value.replace(/[^0-9]/g,"").slice(0,6))} required/></label><button className="prism-submit" disabled={busy}>Reverify</button></form></details>
      <details><summary>Replace recovery codes</summary><p className="prism-help">Requires recent MFA. Generating a new set invalidates every previous recovery code. Save the returned set privately; it is shown once.</p><button className="prism-secondary" disabled={busy} onClick={()=>void run(async signal=>{const next=await admin.recoveryCodes(signal);signal.throwIfAborted();setRecoveryCodes(next);})}>Generate replacement codes</button>{recoveryCodes.length>0&&<><pre className="admin-recovery-codes" tabIndex={0} aria-label="New one-time recovery codes">{recoveryCodes.join("\n")}</pre><button className="prism-text-button" onClick={()=>setRecoveryCodes([])}>Dismiss codes</button></>}</details>
    </>}
    {error&&dashboard&&<p className="prism-notice" data-error="true" role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  </main>;
}
