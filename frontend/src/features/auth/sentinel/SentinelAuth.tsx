import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { publicAuthError } from "../auth.service";
import { administratorIdValid, sentinel, SentinelProblem, type AdminCategory, type AdminChallenge, type AdminEnrollment } from "./sentinel.service";

/** All security transitions require the dedicated backend; category is a presentation hint only. */
export default function SentinelAuth({active,preview=false,reduced=false,onCategory}:{active:boolean;preview?:boolean;reduced?:boolean;onCategory:(value:AdminCategory)=>void}) {
  const navigate=useNavigate(),location=useLocation();
  const demo=import.meta.env.DEV&&preview;
  const [category,setCategory]=useState<AdminCategory>("SUPER_ADMIN");
  useEffect(()=>{onCategory(category);},[category,onCategory]);
  const [stage,setStage]=useState<"credentials"|"mfa"|"enroll"|"enroll-code"|"recovery"|"codes">(location.pathname==="/admin/enroll"?"enroll":location.pathname==="/admin/recover"?"recovery":"credentials");
  const [phase,setPhase]=useState<"idle"|"exit"|"enter">("idle");
  const transitions=useRef<number[]>([]),nextStage=useRef<typeof stage|null>(null),transitioning=useRef(false);
  const heading=useRef<HTMLHeadingElement>(null);
  const stopTransition=()=>{transitions.current.forEach(window.clearTimeout);transitions.current=[];transitioning.current=false;};
  const go=(next:typeof stage)=>{
    stopTransition();nextStage.current=next;
    if(reduced){setStage(next);setPhase("idle");nextStage.current=null;return;}
    transitioning.current=true;setPhase("exit");
    transitions.current=[window.setTimeout(()=>{setStage(next);setPhase("enter");},120),window.setTimeout(()=>{setPhase("idle");transitioning.current=false;nextStage.current=null;heading.current?.focus({preventScroll:true});},240)];
  };
  useEffect(()=>{
    if(reduced&&nextStage.current){const next=nextStage.current;stopTransition();nextStage.current=null;setStage(next);setPhase("idle");}
  },[reduced]);
  const [id,setId]=useState(""),[password,setPassword]=useState(""),[visible,setVisible]=useState(false);
  const [confirmation,setConfirmation]=useState("");
  const [otp,setOtp]=useState(""),[invitation,setInvitation]=useState(""),[recovery,setRecovery]=useState("");
  const [challenge,setChallenge]=useState<AdminChallenge|AdminEnrollment|null>(null),[codes,setCodes]=useState<string[]>([]);
  const [pending,setPending]=useState(false),[error,setError]=useState("");
  const [clock,setClock]=useState(Date.now());
  const request=useRef<AbortController|null>(null),attempt=useRef<string|null>(null),committed=useRef(false);
  const expired=challenge!==null && Date.parse(challenge.expiresAt)<=clock;
  const cancel=()=>{
    request.current?.abort();request.current=null;
    const token=attempt.current;attempt.current=null;
    if(token&&!committed.current) void sentinel.cancel(token,AbortSignal.timeout(5000)).catch(()=>{});
  };
  useEffect(()=>{
    if(!active) {cancel();stopTransition();setPhase("idle");nextStage.current=null;setPending(false);setPassword("");setConfirmation("");setOtp("");setInvitation("");setRecovery("");setChallenge(null);setCodes([]);setStage("credentials");}
    return ()=>{cancel();stopTransition();};
  },[active]);
  useEffect(()=>{if(!challenge)return;setClock(Date.now());const timer=window.setInterval(()=>setClock(Date.now()),1000);return()=>window.clearInterval(timer);},[challenge]);
  async function run(task:(signal:AbortSignal)=>Promise<void>) {
    if(!active||request.current||transitioning.current)return;
    if(demo){setError("Development layout only. No administrative session or fixture authentication is created.");return;}
    const controller=new AbortController();request.current=controller;setPending(true);setError("");
    try {await task(controller.signal);}
    catch(e){if(!controller.signal.aborted&&request.current===controller)setError(publicAuthError(e));}
    finally {if(request.current===controller){request.current=null;setPending(false);}}
  }
  async function submit(signal:AbortSignal) {
    if(stage==="credentials") {
      if(!administratorIdValid(id)||!password)throw new SentinelProblem("INVALID_CREDENTIALS");
      const next=await sentinel.login(id,password,category,signal);signal.throwIfAborted();
      attempt.current=next.challengeId;setChallenge(next);setPassword("");setOtp("");go("mfa");
    } else if(stage==="mfa"&&challenge) {
      const verified=await sentinel.verify(challenge.challengeId,otp,signal);
      signal.throwIfAborted();
      const confirmed=await sentinel.session(signal);signal.throwIfAborted();
      if(!confirmed||confirmed.accountId!==verified.accountId||confirmed.category!==verified.category)throw new Error("Session changed");
      committed.current=true;attempt.current=null;navigate("/admin/control-room",{replace:true});
    } else if(stage==="enroll") {
      if([...password].length<15||new TextEncoder().encode(password).length>72) {setError("Use at least 15 characters and no more than 72 UTF-8 bytes.");return;}
      if(password!==confirmation) {setError("The passwords must match.");return;}
      const next=await sentinel.startEnrollment(invitation,password,signal);signal.throwIfAborted();
      attempt.current=next.challengeId;setChallenge(next);setPassword("");setConfirmation("");setInvitation("");setOtp("");go("enroll-code");
    } else if(stage==="enroll-code"&&challenge) {
      const next=await sentinel.finishEnrollment(challenge.challengeId,otp,signal);signal.throwIfAborted();
      attempt.current=null;setCodes(next);setChallenge(null);setOtp("");go("codes");
    } else if(stage==="recovery") {
      const next=await sentinel.recover(id,password,recovery,signal);signal.throwIfAborted();
      setInvitation(next.invitationToken);setPassword("");setRecovery("");go("enroll");
    }
  }
  const back=()=>{cancel();setPending(false);setChallenge(null);setPassword("");setConfirmation("");setOtp("");setError("");setCodes([]);setInvitation("");setRecovery("");go("credentials");};
  const secret=stage==="enroll-code"&&challenge&&"manualSecret" in challenge?challenge:null;
  return <div className="sentinel-auth" data-stage={stage} data-phase={phase} inert={phase!=="idle"}>
    {demo&&<p className="prism-help">Development presentation only. Backend authentication is required.</p>}
    <h2 ref={heading} tabIndex={-1} className="sentinel-stage-heading">{({credentials:"Verify your identity",mfa:"Verify your authenticator",enroll:"Enroll your authenticator","enroll-code":"Confirm your authenticator",recovery:"Controlled account recovery",codes:"Store your recovery codes"})[stage]}</h2>
    {stage==="codes"?<>
      <p className="prism-help">Enrollment is complete. Save these single-use codes in a secure password manager. They will not be shown again. Sign in with a fresh authenticator code to enter.</p>
      <pre className="sentinel-recovery-codes" tabIndex={0} aria-label="One-time recovery codes">{codes.join("\n")}</pre>
      <button className="prism-submit" type="button" onClick={back}>Return to sign in</button>
    </>:<form className="prism-form" aria-label="SENTINEL administrative authentication" aria-busy={pending} onSubmit={e=>{e.preventDefault();void run(submit);}}>
      <fieldset disabled={!active||pending}>
        {stage==="credentials"&&<div className="sentinel-categories" role="group" aria-label="Administrative category">
          {(["SUPER_ADMIN","MODERATOR"] as const).map(value=><button type="button" key={value} aria-pressed={category===value} onClick={()=>setCategory(value)}>{value==="SUPER_ADMIN"?"Super Admin":"Moderator"}</button>)}
        </div>}
        {(stage==="credentials"||stage==="recovery")&&<label className="prism-field">Administrator ID<input className="sentinel-input" name="administratorId" type="text" value={id} onChange={e=>setId(e.currentTarget.value)} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} minLength={12} maxLength={16} required aria-describedby="sentinel-id-hint"/><span id="sentinel-id-hint" className="prism-help">Case-sensitive. {category==="SUPER_ADMIN"?"SA@":"MD@"} prefix is an identifier convention, not authorization.</span></label>}
        {stage==="enroll"&&<label className="prism-field">Private enrollment token<input className="sentinel-input" name="invitationToken" type="password" autoComplete="off" value={invitation} onChange={e=>setInvitation(e.currentTarget.value)} required maxLength={64}/></label>}
        {(stage==="credentials"||stage==="enroll"||stage==="recovery")&&<label className="prism-field">{stage==="enroll"?"New individual password":"Password"}<span className="prism-input-wrap"><input name="password" type={visible?"text":"password"} autoComplete={stage==="enroll"?"new-password":"current-password"} value={password} onChange={e=>setPassword(e.currentTarget.value)} required/><button className="prism-eye" type="button" aria-label={visible?"Hide password":"Show password"} aria-pressed={visible} onClick={()=>setVisible(!visible)}>{visible?"Hide":"Show"}</button></span></label>}
        {stage==="enroll"&&<label className="prism-field">Confirm password<input name="confirmation" type="password" autoComplete="new-password" value={confirmation} onChange={e=>setConfirmation(e.currentTarget.value)} required/></label>}
        {stage==="recovery"&&<label className="prism-field">Single-use recovery code<input className="sentinel-input" name="recoveryCode" type="password" autoComplete="off" value={recovery} onChange={e=>setRecovery(e.currentTarget.value)} required maxLength={64}/><span className="prism-help">Recovery revokes existing sessions and requires new authenticator enrollment. It does not bypass MFA.</span></label>}
        {secret&&<div className="sentinel-enrollment">
          <svg className="sentinel-enrollment-qr" role="img" aria-label="SENTINEL authenticator enrollment QR, not member QR sign-in" viewBox={`0 0 ${secret.modules.length} ${secret.modules.length}`} shapeRendering="crispEdges"><rect width="100%" height="100%" fill="white"/>{secret.modules.flatMap((row,y)=>row.map((dark,x)=>dark?<rect key={`${x}:${y}`} x={x} y={y} width="1" height="1" fill="black"/>:null))}</svg>
          <p className="prism-help">Scan locally with your authenticator, or enter this seed manually. Issuer SHIORI, six digits, 30 seconds.</p><code className="sentinel-manual-seed">{secret.manualSecret}</code>
          <p className="prism-help">If enrollment is cancelled or expires, an authorized Super Admin must reissue the invitation.</p>
        </div>}
        {(stage==="mfa"||stage==="enroll-code")&&<label className="prism-field">Six-digit authenticator code<input className="sentinel-input sentinel-otp" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={otp} onChange={e=>setOtp(e.currentTarget.value.replace(/[^0-9]/g,"").slice(0,6))} required/><span className="prism-help" role={expired?"status":undefined}>{expired?"Verification expired. Start again.":`Request expires at ${challenge?new Date(challenge.expiresAt).toLocaleTimeString():"—"}.`}</span></label>}
        {error&&<p className="prism-notice" data-error="true" role="alert">{error}</p>}
        <button className="prism-submit" type="submit" disabled={expired||pending}>{pending?"Verifying…":stage==="credentials"?"Verify identity":stage==="enroll"?"Configure authenticator":stage==="recovery"?"Recover and re-enroll":"Verify authenticator"}</button>
      </fieldset>
    </form>}
    {stage!=="credentials"&&stage!=="codes"&&<button className="prism-text-button" type="button" onClick={back}>Cancel and return to sign in</button>}
    {stage==="credentials"&&<button className="prism-text-button" type="button" disabled={pending} onClick={()=>{setError("");setPassword("");go("recovery");}}>Use a recovery code</button>}
  </div>;
}
