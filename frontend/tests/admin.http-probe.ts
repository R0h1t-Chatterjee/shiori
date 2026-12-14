/** Invoked only by the Java disposable-PostgreSQL test. Never imported by app or ordinary Bun tests. */
import { createHmac } from "node:crypto";
import { createAdminAdapter } from "../src/features/admin/admin.service";

const base=process.env.ADMIN_TEST_BASE_URL??"";
if(!/^http:\/\/127\.0\.0\.1:[0-9]+$/.test(base)||process.env.ADMIN_TEST_DISPOSABLE!=="true")throw Error("Disposable loopback test acknowledgement required");
const invitation=process.env.ADMIN_TEST_INVITATION??"",id=process.env.ADMIN_TEST_ID??"",password=process.env.ADMIN_TEST_PASSWORD??"";
const epoch=Number(process.env.ADMIN_TEST_EPOCH);
if(!invitation||!id||!password||!Number.isFinite(epoch))throw Error("Test fixture missing");
const cookies=new Map<string,string>();
let requests=0;
const client=createAdminAdapter((async(input,init)=>{
  const path=String(input);if(!path.startsWith("/api/admin/"))throw Error("Unexpected test transport path");
  const headers=new Headers(init?.headers);headers.set("Cookie",[...cookies].map(([key,value])=>`${key}=${value}`).join("; "));
  const response=await fetch(new URL(path,base),{...init,headers,redirect:"error"});requests++;
  for(const cookie of response.headers.getSetCookie()) {
    const pair=cookie.split(";",1)[0]!,index=pair.indexOf("=");
    if(index>0)cookies.set(pair.slice(0,index),pair.slice(index+1));
  }
  return response;
}) as typeof fetch);
function otp(secret:string,step:number) {
  const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";let bits=0,value=0;const bytes:number[]=[];
  for(const char of secret){value=(value<<5)|alphabet.indexOf(char);bits+=5;if(bits>=8){bits-=8;bytes.push((value>>bits)&255);}}
  const counter=Buffer.alloc(8);counter.writeBigInt64BE(BigInt(step));const hash=createHmac("sha1",Buffer.from(bytes)).update(counter).digest();const offset=hash[hash.length-1]!&15;
  return String((hash.readUInt32BE(offset)&0x7fffffff)%1_000_000).padStart(6,"0");
}
const signal=AbortSignal.timeout(30000);
if(await client.session(signal)!==null)throw Error("Unexpected preauthentication session");
const setup=await client.startEnrollment(invitation,password,signal);
const step=Math.floor(epoch/30);
const codes=await client.finishEnrollment(setup.challengeId,otp(setup.manualSecret,step-1),signal);
if(codes.length!==10)throw Error("Recovery code contract failed");
try{await client.login(id,password,"MODERATOR",signal);throw Error("Wrong category accepted");}catch(error){if(!(error instanceof Error)||!("code"in error)||error.code!=="INVALID_CREDENTIALS")throw error;}
const challenge=await client.login(id,password,"SUPER_ADMIN",signal);
if(await client.session(signal)!==null)throw Error("Password alone established privilege");
const verified=await client.verify(challenge.challengeId,otp(setup.manualSecret,step),signal);
const session=await client.session(signal);
if(!session||session.accountId!==verified.accountId||session.category!=="SUPER_ADMIN")throw Error("Authoritative session mismatch");
const room=await client.adminDashboard(signal);
if(!room.capabilities.includes("ADMINISTRATOR_PROVISIONING"))throw Error("Role capability mismatch");
await client.logout(signal);
if(await client.session(signal)!==null)throw Error("Logout left a privileged session");
console.log(JSON.stringify({result:"PASS",requests,flow:"real TypeScript adapter -> HTTP -> Spring Security -> isolated PostgreSQL",secretsPrinted:false}));
