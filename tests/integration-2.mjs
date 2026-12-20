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



 const base={title:"Inv room "+sfx,description:"d",capacity:2,urgency:"slow",mode:"online",bannerKey:"ocean",category:"social_activities",accessType:"public"};
 const Db=(await import("better-sqlite3")).default;
 const db=new Db((process.env.DATABASE_PATH||"./data/whosin.db"));
 // admin
 const AD=await mk("root"+sfx); db.prepare("update users set role='admin' where id=?").run(AD.id);
 r=await AD.get("/api/admin/overview"); ok(r.s===200&&r.j.isPlatformAdmin,"admin overview",r);
 // report in private community -> community admin (A owns cid; Bo, C members)
 r=await Bo.post("/api/reports",{reportedUserId:C.id,reason:"harassment",communityId:cid}); ok(r.s===200&&r.j?.routedTo==="community_admin","private community report -> community admin",r);
 r=await A.get("/api/admin/overview"); ok(r.s===200&&r.j.reports.length===1&&!r.j.isPlatformAdmin,"community admin sees only that report",r.j);
 r=await AD.get("/api/admin/overview"); ok(!JSON.stringify(r.j.reports).includes("harassment"),"platform admin doesn't get community report");
 r=await D.post("/api/reports",{reportedUserId:C.id,reason:"spam"}); // platform
 r=await AD.get("/api/admin/overview"); const rep=r.j.reports[0]; ok(rep,"platform admin sees platform report",r.j);
 r=await AD.patch("/api/admin/reports/"+rep.id,{status:"dismissed"}); ok(r.s===200,"admin handles report",r);
 r=await C.get("/api/auth/me"); ok(r.s===200,"reported account never auto-banned");
 // premium priority
 r=await AD.post("/api/admin/users/"+E.id+"/premium",{premium:true}); ok(r.s===200,"grant premium",r);
 const e1=(await E.post("/api/rooms",{...base,title:"Premium room "+sfx,capacity:9})).j; const eid=e1?.id??e1?.room?.id;
 const d1=(await D.post("/api/rooms",{...base,title:"Normal room "+sfx,capacity:9})).j; const nid=d1?.id??d1?.room?.id;
 r=await C.get("/api/discover"); const order=ids(r.j?.rooms); ok(order.indexOf(eid)>=0&&order.indexOf(eid)<order.indexOf(nid),"premium room ranks first",order.slice(0,5));
 // invitation flow
 const I=(await A.post("/api/rooms",{...base,title:"Invite flow "+sfx})).j; const iid=I?.id??I?.room?.id;
 r=await Bo.post("/api/rooms/"+iid+"/join-requests"); let q=(await A.get("/api/rooms/"+iid+"/requests")).j.pending[0];
 r=await A.post("/api/room-requests/"+q.id,{action:"approve"}); ok(r.s===200,"fill room");
 r=await C.post("/api/rooms/"+iid+"/join-requests"); ok(r.s===200,"carol requests full room");
 r=await Bo.post("/api/rooms/"+iid+"/leave"); ok(r.s===200,"bob leaves -> vacancy",r);
 q=(await A.get("/api/rooms/"+iid+"/requests")).j.pending[0]; ok(q,"pending still there after vacancy");
 r=await A.post("/api/room-requests/"+q.id,{action:"reject"}); ok(r.s===200,"creator rejects carol");
 r=await C.post("/api/rooms/"+iid+"/join-requests"); ok(r.s>=400,"declined user can't re-request without invite",r.s);
 r=await A.post("/api/rooms/"+iid+"/invitations",{userId:C.id}); ok(r.s===200,"creator invites carol",r);
 r=await C.get("/api/discover"); ok(ids(r.j?.rooms).includes(iid),"invited room back in carol's feed",ids(r.j?.rooms));
 r=await C.get("/api/inbox"); ok(JSON.stringify(r.j).toLowerCase().includes("invit")||JSON.stringify(r.j).includes("opened"),"carol notified",r.j);
 // hidden room + invited user via share link
 r=await A.patch("/api/rooms/"+iid,{isHidden:true}); 
 r=await C.get("/api/share/rooms/"+iid); ok(r.s===200,"invited user can open hidden-room share link",r.s);
 r=await C.post("/api/rooms/"+iid+"/join-requests"); console.log("INFO join-request on hidden room for invited user ->",r.s);
 r=await D.get("/api/share/rooms/"+iid); ok(r.s===404,"uninvited user: hidden share link 404");
 // account deletion by admin: D requested? make fresh
 const X=await mk("gone"+sfx); const xr=(await X.post("/api/rooms",{...base,title:"Gone room "+sfx})).j; const xid=xr?.id??xr?.room?.id;
 r=await AD.del("/api/admin/users/"+X.id); ok(r.s===409,"can't delete account that didn't request",r.s);
 await X.post("/api/account/deletion");
 r=await AD.del("/api/admin/users/"+X.id); ok(r.s===200,"admin deletes requested account",r);
 r=await C.get("/api/rooms/"+xid); ok(r.s===404,"empty room deleted with owner",r.s);
 r=await new U("x").post("/api/auth/login",{identifier:X.n,password:pw}); ok(r.s>=400,"deleted account can't log in",r.s);
 r=await AD.del("/api/admin/users/"+AD.id); ok(r.s>=400,"admin can't self-delete",r.s);
 // reregister same username after deletion allowed? informational
 // QR lib sanity
 console.log("PASS",pass,"FAIL",fail.length); fail.forEach(f=>console.log(" ✗",f));
};
run().catch(e=>{console.log("CRASH",e)});
