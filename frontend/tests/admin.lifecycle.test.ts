/** Actual component handlers with deterministic hook/network doubles. No browser/paint claim. */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { administratorIdValid, AdminProblem } from "../src/features/admin/admin.service";
type Node={type:unknown;props:Record<string,any>;children:any[]};
const session=(id="admin-a",category="SUPER_ADMIN")=>({status:"AUTHENTICATED",accountId:id,administratorId:"SA@Abcdef123!xyz",displayName:id,category,authenticatedAt:"2026-12-11T04:00:00Z",mfaAt:"2026-12-11T04:00:00Z",expiresAt:"2100-01-01T00:00:00Z"});
const defer=<T>()=>{let resolve!:(value:T)=>void,reject!:(error:unknown)=>void;const promise=new Promise<T>((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
function harness(kind:"auth"|"room",adapter:Record<string,any>,initial:Record<string,any>={}) {
  const saved=new Map(["window","document"].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  let cursor=0,dirty=true,tree:Node,props={active:true,reduced:false,onCategory(){},...initial},clock=0,timerId=0;
  const values:any[]=[],effects:{deps:any[];cleanup?:()=>void}[]=[],pending:(()=>void)[]=[];
  const timers=new Map<number,{at:number;fn:()=>void;interval:number}>(),listeners=new Map<string,Set<()=>void>>(),navigations:string[]=[];
  const add=(name:string,fn:()=>void)=>{if(!listeners.has(name))listeners.set(name,new Set());listeners.get(name)!.add(fn);};
  const remove=(name:string,fn:()=>void)=>listeners.get(name)?.delete(fn);
  const schedule=(fn:()=>void,ms:number,interval=0)=>{const key=++timerId;timers.set(key,{at:clock+ms,fn,interval});return key;};
  const globals={window:{setTimeout:(fn:()=>void,ms:number)=>schedule(fn,ms),clearTimeout:(key:number)=>timers.delete(key),setInterval:(fn:()=>void,ms:number)=>schedule(fn,ms,ms),clearInterval:(key:number)=>timers.delete(key),addEventListener:add,removeEventListener:remove},document:{hidden:false,addEventListener:add,removeEventListener:remove}};
  for(const[key,value]of Object.entries(globals))Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});
  const useState=(initial:any)=>{const slot=cursor++;if(!(slot in values))values[slot]=typeof initial==="function"?initial():initial;return [values[slot],(value:any)=>{const next=typeof value==="function"?value(values[slot]):value;if(!Object.is(next,values[slot])){values[slot]=next;dirty=true;}}];};
  const useRef=(initial:any)=>{const slot=cursor++;if(!(slot in values))values[slot]={current:initial};return values[slot];};
  const useEffect=(callback:()=>void|(()=>void),deps:any[])=>{const slot=cursor++,old=effects[slot];if(!old||deps.some((dep,i)=>!Object.is(dep,old.deps[i])))pending.push(()=>{old?.cleanup?.();const cleanup=callback();effects[slot]={deps,...(typeof cleanup==="function"?{cleanup}:{})};});};
  const createElement=(type:any,props:any,...children:any[]):Node=>{if(props?.ref)props.ref.current={focus(){}};return {type,props:props??{},children};};
  const navigate=(path:string)=>navigations.push(path);
  const filename=kind==="auth"?"AdminAuth":"AdminRoute";
  const source=new Bun.Transpiler({loader:"tsx",tsconfig:{compilerOptions:{jsx:"react"}}}).transformSync(readFileSync(new URL(`../src/features/admin/${filename}.tsx`,import.meta.url),"utf8"))
    .replace(/^import[\s\S]*?from\s+["'][^"']+["'];?\s*/gm,"").replace(/^import\s*["'][^"']+["'];?\s*/gm,"").replace(`export default function ${filename}`,`function ${filename}`).replaceAll("import.meta.env.DEV","true");
  const component=new Function("React","useEffect","useRef","useState","useLocation","useNavigate","Link","publicAuthError","administratorIdValid","admin","AdminProblem","AdminDashboard",`${source};return ${filename};`)
    ({createElement},useEffect,useRef,useState,()=>({pathname:props.pathname??"/admin/login"}),()=>navigate,"Link",(e:unknown)=>e instanceof Error?e.message:"Error",administratorIdValid,adapter,AdminProblem,()=>null);
  const render=()=>{let guard=0;do{if(++guard>50)throw Error("Render did not settle");dirty=false;cursor=0;tree=component(props);pending.splice(0).forEach(fn=>fn());}while(dirty);};
  const nodes=(node:any=tree):Node[]=>{if(Array.isArray(node))return node.flatMap(v=>nodes(v));if(!node||typeof node!=="object"||!("type"in node))return [];return[node,...node.children.flatMap((child:any)=>nodes(child))];};
  render();
  return {
    nodes,navigations,adapter,
    async flush(){for(let i=0;i<25;i++){await Promise.resolve();if(dirty)render();}},
    update(next:Record<string,any>){props={...props,...next};render();},
    emit(name:string){listeners.get(name)?.forEach(fn=>fn());},
    tick(ms:number){const end=clock+ms;for(let i=0;i<1000;i++){const item=[...timers].filter(([,v])=>v.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!item)break;clock=item[1].at;timers.delete(item[0]);item[1].fn();if(item[1].interval)timers.set(item[0],{...item[1],at:clock+item[1].interval});if(dirty)render();}clock=end;},
    change(predicate:(node:Node)=>boolean,value:string){const node=nodes().find(predicate);if(!node)throw Error("Field missing");node.props.onChange({currentTarget:{value}});render();},
    submit(index=0){nodes().filter(n=>n.type==="form")[index]!.props.onSubmit({preventDefault(){}});if(dirty)render();},
    close(){effects.forEach(e=>e?.cleanup?.());const left=[...listeners.values()].reduce((sum,v)=>sum+v.size,0);for(const[key,descriptor]of saved){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key);}return{timers:timers.size,listeners:left};},
  };
}
function fake() {
  const calls:any[]=[];
  const adapter:any={
    async login(...args:any[]){calls.push(["login",...args]);return {status:"MFA_REQUIRED",challengeId:"fixture-challenge",expiresAt:"2100-01-01T00:00:00Z"};},
    async verify(...args:any[]){calls.push(["verify",...args]);return session();},
    async session(){calls.push(["session"]);return session();},
    async cancel(...args:any[]){calls.push(["cancel",...args]);},
    async startEnrollment(...args:any[]){calls.push(["startEnrollment",...args]);return {challengeId:"enrollment-fixture",expiresAt:"2100-01-01T00:00:00Z",modules:Array.from({length:21},()=>Array(21).fill(false)),manualSecret:"A".repeat(32)};},
    async adminDashboard(){return {session:session(),capabilities:["ADMINISTRATOR_PROVISIONING"]};},
    async reauthenticate(){},async provision(){return {accountId:"new",administratorId:"MD@Abcdef123!xyz",invitationToken:"fixture-token",expiresAt:"2100-01-01T00:00:00Z"};},
  };
  return {adapter,calls};
}
function credentials(h:ReturnType<typeof harness>) {
  h.change(n=>n.props.name==="administratorId","SA@Abcdef123!xyz");
  h.change(n=>n.props.name==="password","An individual fixture passphrase");h.submit();
}
describe("ADMIN actual component security lifecycle",()=>{
  test("private administrator enrollment keeps its independent 15-character and 72-byte password policy",async()=>{
    const f=fake(),h=harness("auth",f.adapter,{pathname:"/admin/enroll",reduced:true});
    try{
      h.change(n=>n.props.name==="invitationToken","private-fixture-token");
      h.change(n=>n.props.name==="password","A".repeat(14));h.submit();await h.flush();
      expect(f.calls.some(v=>v[0]==="startEnrollment")).toBe(false);
      expect(h.nodes().some(n=>n.props.role==="alert"&&String(n.children).includes("15 characters"))).toBe(true);
      h.change(n=>n.props.name==="password","🎬".repeat(19));h.submit();await h.flush();
      expect(f.calls.some(v=>v[0]==="startEnrollment")).toBe(false);
      expect(h.nodes().some(n=>n.props.role==="alert"&&String(n.children).includes("72 UTF-8 bytes"))).toBe(true);
      h.change(n=>n.props.name==="password","A".repeat(15));h.submit();await h.flush();
      expect(f.calls.some(v=>v[0]==="startEnrollment")).toBe(true);
      expect(h.nodes().find(n=>n.props.className==="admin-auth")!.props["data-stage"]).toBe("enroll-code");
    }finally{h.close();}
  });
  test("category selection synchronizes accent state and is sent as a credential hint only",async()=>{
    const f=fake(),categories:string[]=[],h=harness("auth",f.adapter,{reduced:true,onCategory:(value:string)=>categories.push(value)});
    try{
      expect(h.nodes().find(n=>n.type==="form")?.props["aria-label"]).toBe("Administrator Authentication");
      expect(categories).toEqual(["SUPER_ADMIN"]);
      h.nodes().find(n=>n.type==="button"&&n.children.includes("Moderator"))!.props.onClick();await h.flush();
      expect(categories.at(-1)).toBe("MODERATOR");credentials(h);await h.flush();
      expect(f.calls.find(v=>v[0]==="login")[3]).toBe("MODERATOR");expect(h.navigations).toEqual([]);
    }finally{h.close();}
  });
  test("password leads only to MFA; exact ID and explicit OTP submission precede authoritative session navigation",async()=>{
    const f=fake(),h=harness("auth",f.adapter);
    try{
      credentials(h);await h.flush();expect(h.navigations).toEqual([]);h.tick(240);await h.flush();
      expect(h.nodes().find(n=>n.props.className==="admin-auth")!.props["data-stage"]).toBe("mfa");
      expect(f.calls.find(v=>v[0]==="login")[1]).toBe("SA@Abcdef123!xyz");
      h.change(n=>n.props.name==="code","12 34-56");expect(f.calls.some(v=>v[0]==="verify")).toBe(false);
      h.submit();await h.flush();expect(f.calls.find(v=>v[0]==="verify")[2]).toBe("123456");
      expect(h.navigations).toEqual(["/admin/dashboard"]);
    }finally{expect(h.close()).toEqual({timers:0,listeners:0});}
  });
  test("invalid OTP and expired challenge do not create an authenticated destination",async()=>{
    const f=fake();f.adapter.verify=async()=>{throw new AdminProblem("INVALID_CODE");};
    const h=harness("auth",f.adapter,{reduced:true});
    try{credentials(h);await h.flush();h.change(n=>n.props.name==="code","123456");h.submit();await h.flush();expect(h.nodes().some(n=>n.props.role==="alert")).toBe(true);expect(h.navigations).toEqual([]);}
    finally{h.close();}
    f.adapter.login=async()=>({status:"MFA_REQUIRED",challengeId:"expired",expiresAt:"2000-01-01T00:00:00Z"});
    const expired=harness("auth",f.adapter,{reduced:true});
    try{credentials(expired);await expired.flush();expect(expired.nodes().find(n=>n.type==="button"&&n.props.type==="submit")!.props.disabled).toBe(true);expect(expired.navigations).toEqual([]);}
    finally{expired.close();}
  });
  test("cancelled/stale MFA cannot navigate and requests bound challenge cancellation",async()=>{
    const f=fake(),pending=defer<any>();f.adapter.verify=async()=>pending.promise;
    const h=harness("auth",f.adapter,{reduced:true});
    try{credentials(h);await h.flush();h.change(n=>n.props.name==="code","123456");h.submit();await h.flush();h.update({active:false});pending.resolve(session());await h.flush();expect(h.navigations).toEqual([]);expect(f.calls.some(v=>v[0]==="cancel"&&v[1]==="fixture-challenge")).toBe(true);expect(f.calls.some(v=>v[0]==="session")).toBe(false);}
    finally{expect(h.close()).toEqual({timers:0,listeners:0});}
  });
  test("mismatched final server identity cannot inherit a verified account",async()=>{
    const f=fake();f.adapter.session=async()=>session("another-admin","MODERATOR");
    const h=harness("auth",f.adapter,{reduced:true});
    try{credentials(h);await h.flush();h.change(n=>n.props.name==="code","123456");h.submit();await h.flush();expect(h.navigations).toEqual([]);expect(h.nodes().some(n=>n.props.role==="alert")).toBe(true);}
    finally{h.close();}
  });
  test("runtime reduced motion resolves an in-flight mode switch and clears transition timers",async()=>{
    const f=fake(),h=harness("auth",f.adapter);
    try{credentials(h);await h.flush();expect(h.nodes().find(n=>n.props.className==="admin-auth")!.props["data-phase"]).toBe("exit");h.update({reduced:true});expect(h.nodes().find(n=>n.props.className==="admin-auth")!.props["data-stage"]).toBe("mfa");expect(h.nodes().find(n=>n.props.className==="admin-auth")!.props.inert).toBe(false);}
    finally{expect(h.close()).toEqual({timers:0,listeners:0});}
  });
  test("Admin dashboard identity loss/switch clears typed secrets and aborts stale actions",async()=>{
    const f=fake(),pending=defer<void>();let actionSignal:AbortSignal|undefined;
    f.adapter.adminDashboard=async()=>({session:session("admin-a","MODERATOR"),capabilities:["MODERATION_BOUNDARY"]});
    f.adapter.reauthenticate=async(_password:string,_code:string,signal:AbortSignal)=>{actionSignal=signal;await pending.promise;};
    const h=harness("room",f.adapter);
    try{
      await h.flush();h.change(n=>n.props.autoComplete==="current-password","admin-A-sensitive");h.change(n=>n.props.autoComplete==="one-time-code","123456");h.submit();await h.flush();
      f.adapter.adminDashboard=async()=>{throw new AdminProblem("UNAUTHENTICATED");};h.emit("focus");await h.flush();expect(actionSignal!.aborted).toBe(true);
      f.adapter.adminDashboard=async()=>({session:session("admin-b","MODERATOR"),capabilities:["MODERATION_BOUNDARY"]});h.emit("focus");await h.flush();
      pending.resolve();await h.flush();
      expect(h.nodes().find(n=>n.props.autoComplete==="current-password")!.props.value).toBe("");
      expect(h.nodes().find(n=>n.props.autoComplete==="one-time-code")!.props.value).toBe("");
      expect(JSON.stringify(h.nodes())).not.toContain("admin-A-sensitive");expect(JSON.stringify(h.nodes())).not.toContain("Identity reverified by the server.");
      expect(h.nodes().filter(n=>n.type==="form")).toHaveLength(1);
    }finally{expect(h.close()).toEqual({timers:0,listeners:0});}
  });
});
