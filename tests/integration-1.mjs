const B=process.env.BASE_URL||"http://localhost:3999";

let pass=0, fail=[];
const ok=(c,n,x)=>{ if(c){pass++;} else {fail.push(n+(x!==undefined?" -> "+JSON.stringify(x).slice(0,200):""));} };
class U{ constructor(n){this.n=n;this.ck="";}
 async f(m,p,b){ const r=await fetch(B+p,{method:m,headers:{"content-type":"application/json",cookie:this.ck},body:b?JSON.stringify(b):undefined,redirect:"manual"});
  const sc=r.headers.getSetCookie?.()||[]; for(const c of sc){this.ck=c.split(";")[0];}
  let j=null; try{j=await r.json();}catch{} return {s:r.status,j}; }
 get(p){return this.f("GET",p)} post(p,b){return this.f("POST",p,b||{})} patch(p,b){return this.f("PATCH",p,b)} del(p,b){return this.f("DELETE",p,b)}
}
const pw="Passw0rd!x";
async function mk(n){const u=new U(n); const r=await u.post("/api/auth/register",{username:n,email:n+"@t.io",password:pw}); u.reg=r; const me=await u.get("/api/auth/me"); u.id=me.j?.user?.id??me.j?.id; return u;}
const ids=(a,k="id")=>(a||[]).map(x=>x[k]);
const run=async()=>{
 const sfx=Math.random().toString(36).slice(2,6);
 const [A,Bo,C,D,E]=await Promise.all(["alice","bob","carol","dave","erin"].map(n=>mk(n+sfx)));
 ok(A.id&&Bo.id,"register+me",A.reg);
 // duplicates / moderation
 let r=await new U("x").post("/api/auth/register",{username:A.n.toUpperCase(),email:"z"+sfx+"@t.io",password:pw}); ok(r.s>=400,"duplicate username (case-insens)",r);
 r=await new U("x").post("/api/auth/register",{username:"admin",email:"q"+sfx+"@t.io",password:pw}); ok(r.s>=400,"reserved username",r);
 r=await new U("x").post("/api/auth/register",{username:"fine"+sfx,email:A.n+"@t.io",password:pw}); ok(r.s>=400,"duplicate email",r);
 // unauth
 r=await new U("x").get("/api/rooms?q=a"); ok(r.s===401,"unauth 401",r.s);

 // communities
 r=await A.post("/api/communities",{name:"Club"+sfx,description:"hello",passcode:"abcd"}); const cid=r.j?.id??r.j?.community?.id; ok(r.s===200&&cid,"create community",r);
 r=await Bo.get("/api/communities?q=Club"+sfx); ok(ids(r.j?.communities).includes(cid),"community searchable",r);
 r=await Bo.post(`/api/communities/${cid}/join`,{passcode:"wrong"}); ok(r.s>=400,"wrong passcode rejected",r);
 r=await Bo.post(`/api/communities/${cid}/join`,{passcode:"abcd"}); ok(r.s===200,"community join request",r);
 r=await C.post(`/api/communities/${cid}/join`,{passcode:"abcd"}); ok(r.s===200,"carol join request");
 r=await Bo.get(`/api/communities/${cid}/requests`); ok(r.s>=400,"non-creator can't list community requests",r.s);
 r=await A.get(`/api/communities/${cid}/requests`); const reqs=r.j?.requests||[]; ok(reqs.length===2,"creator sees 2 requests",r);
 const rb=reqs.find(x=>(x.username||x.requester?.username)===Bo.n)||reqs[0];
 r=await Bo.post(`/api/community-requests/${rb.id}`,{action:"approve"}); ok(r.s>=400,"non-creator can't approve community request",r.s);
 for(const q of reqs){ r=await A.post(`/api/community-requests/${q.id}`,{action:"approve"}); ok(r.s===200,"approve community req",r);}
 r=await Bo.get("/api/communities?scope=joined"); ok(ids(r.j?.communities).includes(cid),"bob joined community");
 r=await D.get(`/api/communities/${cid}`); ok(r.s===404||r.s===403,"outsider can't open community detail",r.s);


 // rooms
 const base={title:"Study group "+sfx,description:"desc",capacity:2,urgency:"slow",mode:"online",bannerKey:"ocean",category:"projects_challenges",accessType:"public",whatsappLink:"https://chat.whatsapp.com/ABC123xyz"};
 r=await A.post("/api/rooms",base); const rid=r.j?.id??r.j?.room?.id; ok(r.s===200&&rid,"create public room",r);
 r=await A.post("/api/rooms",{...base,title:"damn "+"shit fuck"}); ok(r.s>=400,"room title moderation",r.s);
 r=await A.post("/api/rooms",{...base,mode:"offline"}); ok(r.s>=400,"offline needs location",r.s);
 r=await A.post("/api/rooms",{...base,accessType:"community",communityId:cid,title:"Comm room "+sfx}); const crid=r.j?.id??r.j?.room?.id; ok(crid,"create community room",r);
 r=await D.post("/api/rooms",{...base,accessType:"community",communityId:cid,title:"Sneaky "+sfx}); ok(r.s>=400,"non-member can't create room in community",r.s);
 // discovery
 r=await D.get("/api/discover"); ok(ids(r.j?.rooms).includes(rid),"outsider discovers public room",r.s);
 ok(!ids(r.j?.rooms).includes(crid),"outsider does NOT discover community room");
 r=await Bo.get("/api/discover"); ok(ids(r.j?.rooms).includes(crid),"community member discovers community room");
 r=await D.get("/api/rooms?q=Comm room "+sfx); ok(!ids(r.j?.rooms).includes(crid),"outsider search hides community room",r.j);
 r=await D.get("/api/rooms/"+crid); ok(r.s===404,"outsider GET community room = 404",r.s);
 r=await D.get("/api/rooms/"+crid+"/messages"); ok(r.s===404,"outsider chat = 404",r.s);
 r=await D.post("/api/rooms/"+crid+"/join-requests"); ok(r.s>=400,"outsider can't request community room",r.s);
 r=await D.get("/api/share/rooms/"+crid); ok(!JSON.stringify(r.j).includes("Comm room"),"share link doesn't leak community room title",r.j);
 // creator-only
 r=await Bo.patch("/api/rooms/"+rid,{title:"hacked room"}); ok(r.s>=400,"non-creator can't edit room",r.s);
 r=await Bo.del("/api/rooms/"+rid); ok(r.s>=400,"non-creator can't delete room",r.s);
 r=await Bo.post("/api/rooms/"+rid+"/transfer",{userId:Bo.id}); ok(r.s>=400,"non-creator can't transfer",r.s);
 // join requests, capacity 2 (creator + 1)
 r=await Bo.post("/api/rooms/"+rid+"/join-requests"); ok(r.s===200,"bob requests",r);
 r=await C.post("/api/rooms/"+rid+"/join-requests"); ok(r.s===200,"carol requests",r);
 r=await Bo.post("/api/rooms/"+rid+"/join-requests"); ok(r.s>=400,"duplicate request blocked",r.s);
 r=await A.get("/api/rooms/"+rid+"/requests"); const pend=r.j?.pending||[]; ok(pend.length===2,"creator sees 2 pending",r.j);
 ok(pend[0]&&(pend[0].requesterId===Bo.id||pend[0].userId===Bo.id||JSON.stringify(pend[0]).includes(Bo.n)),"oldest first",pend[0]);
 const pb=pend.find(x=>JSON.stringify(x).includes(Bo.n))||pend[0], pc=pend.find(x=>JSON.stringify(x).includes(C.n))||pend[1];
 r=await Bo.post("/api/room-requests/"+pc.id,{action:"approve"}); ok(r.s>=400,"requester can't approve",r.s);
 r=await C.get("/api/rooms/"+rid+"/messages"); ok(r.s===404||r.s===403,"pending user can't read chat",r.s);
 r=await A.post("/api/room-requests/"+pb.id,{action:"approve"}); ok(r.s===200,"approve bob",r);
 r=await Bo.get("/api/rooms/"+rid+"/messages"); ok(r.s===200,"bob reads chat",r.s);
 r=await A.get("/api/rooms/"+rid+"/requests"); const hist=r.j?.history||[]; ok(hist.some(x=>JSON.stringify(x).includes("expired")),"carol expired when room filled",r.j);
 r=await A.post("/api/room-requests/"+pc.id,{action:"approve"}); ok(r.s>=400,"can't approve expired/full",r.s);
 r=await D.get("/api/discover"); ok(!ids(r.j?.rooms).includes(rid),"full room not in swipe discovery");
 r=await D.get("/api/rooms?q=Study group "+sfx); ok(ids(r.j?.rooms).includes(rid),"full room still in manual search",r.j);
 r=await D.post("/api/rooms/"+rid+"/join-requests"); ok(r.s===200,"request to full room stored",r);
 r=await A.get("/api/rooms/"+rid+"/requests"); ok((r.j?.pending||[]).length===1,"full-room request pending",r.j);
 // chat
 r=await Bo.post("/api/rooms/"+rid+"/messages",{body:"hello team fuck"}); ok(r.s===200,"send message",r);
 r=await Bo.get("/api/rooms/"+rid+"/messages"); ok(JSON.stringify(r.j).includes("hello team")&&!JSON.stringify(r.j).includes("fuck"),"message censored",r.j);
 r=await D.post("/api/rooms/"+rid+"/messages",{body:"hi"}); ok(r.s>=400,"non-member can't post",r.s);
 r=await A.get("/api/rooms/"+rid+"/activity"); ok(r.s===200,"activity",r.s);
 // meetings
 r=await Bo.post("/api/rooms/"+rid+"/meetings",{kind:"zoom",title:"Sync",startsAt:new Date(Date.now()+86400000).toISOString(),link:"https://zoom.us/j/1"}); ok(r.s>=400,"member can't create meeting",r.s);
 r=await A.post("/api/rooms/"+rid+"/meetings",{kind:"zoom",title:"Sync",startsAt:new Date(Date.now()+86400000).toISOString(),link:"https://evil.com/j/1"}); ok(r.s>=400,"bad zoom host rejected",r.s);
 r=await A.post("/api/rooms/"+rid+"/meetings",{kind:"zoom",title:"Sync",startsAt:new Date(Date.now()+86400000).toISOString(),link:"https://zoom.us/j/1"}); ok(r.s===200,"creator creates meeting",r);
 r=await Bo.get("/api/rooms/"+rid+"/meetings"); ok(r.s===200,"member lists meetings");
 r=await D.get("/api/rooms/"+rid+"/meetings"); ok(r.s===404||r.s===403,"outsider meetings blocked",r.s);
 // whatsapp visibility
 r=await Bo.get("/api/rooms/"+rid); ok(JSON.stringify(r.j).includes("chat.whatsapp.com"),"member sees whatsapp",r.s);
 r=await D.get("/api/rooms/"+rid); ok(!JSON.stringify(r.j).includes("chat.whatsapp.com"),"non-member never sees whatsapp",r.j);
 r=await D.get("/api/discover"); ok(!JSON.stringify(r.j).includes("chat.whatsapp.com"),"discover doesn't leak whatsapp");
 // space
 r=await Bo.get("/api/rooms/"+rid+"/space"); ok(r.s===200,"space readable by member",r.s);
 r=await Bo.patch("/api/rooms/"+rid+"/space",{theme:"night"}); ok(r.s>=400,"member can't edit space (or invalid)",r.s);
 // hidden rooms
 const r2=(await E.post("/api/rooms",{...base,title:"Hidden one "+sfx,capacity:5})).j; const hid=r2?.id??r2?.room?.id; ok(hid,"erin room");
 r=await D.get("/api/discover"); ok(ids(r.j?.rooms).includes(hid),"erin room visible");
 r=await E.patch("/api/rooms/"+hid,{isHidden:true}); ok(r.s===200,"hide room",r);
 r=await D.get("/api/discover"); ok(!ids(r.j?.rooms).includes(hid),"hidden room not in discovery");
 r=await D.get("/api/rooms?q=Hidden one "+sfx); ok(!ids(r.j?.rooms).includes(hid),"hidden room not in search");
 r=await D.get("/api/share/rooms/"+hid); ok(r.s===404,"hidden room share link 404",r.s);
 r=await D.post("/api/rooms/"+hid+"/join-requests"); ok(r.s>=400,"can't request hidden room",r.s);
 r=await E.patch("/api/rooms/"+hid,{isHidden:false}); 
 r=await E.post("/api/rooms/"+hid+"/hidden-users",{identifier:D.n}); ok(r.s===200,"hide from specific user",r);
 r=await D.get("/api/discover"); ok(!ids(r.j?.rooms).includes(hid),"hidden-from-user respected");
 r=await C.get("/api/discover"); ok(ids(r.j?.rooms).includes(hid),"others still see it");
 // invitation to previously-requested room
 r=await E.get("/api/rooms/"+hid+"/invite-candidates?q="+D.n); ok(r.s===200,"invite candidates",r.s);
 // ownership transfer room
 r=await A.post("/api/rooms/"+rid+"/transfer",{userId:D.id}); ok(r.s>=400,"transfer to non-member rejected",r.s);
 r=await A.post("/api/rooms/"+rid+"/transfer",{userId:Bo.id}); ok(r.s===200,"transfer room to bob",r);
 r=await A.patch("/api/rooms/"+rid,{title:"old owner edit"}); ok(r.s>=400,"old owner lost rights",r.s);
 r=await Bo.patch("/api/rooms/"+rid,{description:"new owner edit"}); ok(r.s===200,"new owner has rights",r.s);
 // community ownership & deletion cascade
 r=await Bo.post(`/api/communities/${cid}/transfer`,{userId:C.id}); ok(r.s>=400,"member can't transfer community",r.s);
 r=await Bo.del(`/api/communities/${cid}`); ok(r.s>=400,"member can't delete community",r.s);
 r=await A.post(`/api/communities/${cid}/transfer`,{userId:D.id}); ok(r.s>=400,"community transfer to non-member rejected",r.s);
 r=await A.post(`/api/communities/${cid}/transfer`,{userId:Bo.id}); ok(r.s===200,"transfer community",r);
 r=await Bo.del(`/api/communities/${cid}`); ok(r.s===200,"owner deletes community",r);
 r=await Bo.get("/api/rooms/"+crid); ok(r.s===404,"community room deleted with community",r.s);
 r=await D.get("/api/share/communities/"+cid); ok(r.s===404,"deleted community link invalid",r.s);
 // reports
 r=await Bo.post("/api/reports",{reportedUserId:Bo.id,reason:"spam"}); ok(r.s>=400,"can't report self",r.s);
 r=await D.post("/api/reports",{reportedUserId:C.id,reason:"spam"}); ok(r.s===200&&r.j?.routedTo==="platform","report routed to platform",r);
 r=await D.post("/api/reports",{reportedUserId:C.id,reason:"spam"}); ok(r.s===409,"duplicate report blocked",r.s);
 r=await D.get("/api/admin/overview"); ok(r.s===403,"non-admin blocked from admin",r.s);
 r=await D.post("/api/admin/users/"+D.id+"/premium",{premium:true}); ok(r.s===403,"non-admin can't grant premium",r.s);
 r=await C.get("/api/auth/me"); ok(!JSON.stringify(r.j).includes("deletion"),"reported user not auto-banned",r.s);
 // account deletion
 r=await D.post("/api/account/deletion"); ok(r.s===200,"request deletion");
 r=await C.del("/api/admin/users/"+D.id); ok(r.s===403,"non-admin can't delete account",r.s);
 // settings/privacy
 r=await C.patch("/api/settings",{contactVisibility:"nobody"}); ok(r.s===200,"privacy update",r);
 r=await C.get("/api/settings"); ok(r.j?.privacy?.contactVisibility==="nobody","privacy persisted",r.j);
 // profile moderation
 r=await C.patch("/api/profile",{bio:"I am a shit person"}); ok(r.s===200&&!JSON.stringify(r.j).includes("shit"),"bio censored",r);
 // friends
 r=await C.post("/api/friends",{userId:E.id}); ok(r.s===200||r.s===201,"friend request",r);
 r=await C.get("/api/profile"); ok(r.s===200,"profile");
 r=await C.get("/api/inbox"); ok(r.s===200,"inbox");
 // logout/auth
 r=await C.post("/api/auth/logout"); r=await C.get("/api/rooms/joined"); ok(r.s===401,"logged out = 401",r.s);
 console.log("PASS",pass,"FAIL",fail.length); fail.forEach(f=>console.log(" ✗",f));
};
run().catch(e=>{console.log("CRASH",e)});
