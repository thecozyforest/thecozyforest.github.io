"use strict";

window.BoothLinks = (() => {
  const base = "https://poseclub-school-booth-default-rtdb.asia-southeast1.firebasedatabase.app";
  const day = 86400000, life = 30 * day, mb = 1024 * 1024, partSize = 8 * mb;
  const tiers = [
    {prefix:"s",count:256,limit:8192}, {prefix:"m",count:64,limit:196608},
    {prefix:"l",count:12,limit:3*mb}, {prefix:"b",count:6,limit:8*mb},
    {prefix:"x",count:3,limit:40*mb}
  ];
  const parts = ["a","b","c","d","e"];
  const tokenFormat = /^(s[0-9a-f]{2}|m[0-3][0-9a-f]|l0[0-9ab]|b0[0-5]|x0[0-2])\.([0-9a-f]{64})\.([0-9a-z]{8,10})$/;
  const timeStamp = {".sv":"timestamp"};
  let recent;

  function request(path,options) {
    return fetch(base+path,{cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",...options});
  }
  function snapshot(profile,layout,theme,capture,printing) {
    return {version:1,layout,theme,capture,printing,school:{
      version:1,brand:profile.brand,
      frames:profile.frames.filter(frame=>frame.id===theme),
      fonts:profile.fonts.filter(font=>font.id===profile.brand.captionFont)
    }};
  }
  // Keep each database chunk within its byte limit, including non-Latin school captions.
  function serialize(value) {
    return JSON.stringify(value).replace(/[^\x20-\x7e]/g,c=>"\\u"+c.charCodeAt(0).toString(16).padStart(4,"0"));
  }
  async function digest(text) {
    const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
    return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
  }
  async function publish(profile,layout,theme,capture,printing) {
    return storeEntry(snapshot(profile,layout,theme,capture,printing));
  }
  async function storeEntry(entry) {
    const raw=serialize(entry);
    // A full size class falls back to the next larger one. Every larger slot accepts smaller records.
    const fitting=tiers.filter(t=>raw.length<=t.limit);
    if(!fitting.length)throw new Error("선택한 프레임과 글꼴의 용량을 줄인 뒤 다시 만들어 주세요.");
    const token=await digest(raw);
    if(recent?.token===token && recent.expires>Date.now()+day)return recent;
    const packet={createdAt:timeStamp};
    for(let i=0;i*partSize<raw.length;i++)packet[parts[i]]=raw.slice(i*partSize,(i+1)*partSize);
    const record={createdAt:timeStamp,token,snapshots:{[token]:packet}};
    for(let attempt=0;attempt<4;attempt++) {
      const info=await request("/boothTimes.json");
      if(!info.ok)throw new Error("학생용 링크 서비스를 열 수 없어요. 잠시 뒤 다시 시도해 주세요.");
      const occupied=await info.json()||{}, now=Date.parse(info.headers.get("date"))||Date.now();
      let slot;
      for(const tier of fitting) {
        const start=crypto.getRandomValues(new Uint32Array(1))[0]%tier.count;
        for(let i=0;i<tier.count;i++) {
          const id=tier.prefix+((start+i)%tier.count).toString(16).padStart(2,"0");
          if(!occupied[id]||occupied[id]+life<=now){slot=id;break;}
        }
        if(slot)break;
      }
      if(!slot)throw new Error("링크 보관함이 잠시 가득 찼어요. 더 작은 글꼴이나 프레임으로 만들거나 내일 다시 시도해 주세요.");
      const response=await request("/.json?print=silent",{method:"PATCH",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({["boothTimes/"+slot]:timeStamp,["booths/"+slot]:record})});
      if(response.status===401||response.status===403)continue;
      if(!response.ok)throw new Error("링크를 저장하지 못했어요. 다시 시도해 주세요.");
      const timeResponse=await request("/boothTimes/"+slot+".json");
      if(!timeResponse.ok)throw new Error("링크 발급 시각을 확인하지 못했어요. 다시 시도해 주세요.");
      const created=await timeResponse.json();
      if(!Number.isSafeInteger(created))throw new Error("학생용 링크를 확인하지 못했어요.");
      const url=new URL("./",location.href);
      const code=slot+"."+token+"."+created.toString(36);
      url.searchParams.set("booth",code);
      recent={url:url.href,code,token,expires:created+life,bytes:raw.length};
      return recent;
    }
    throw new Error("학생용 링크를 저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.");
  }
  // A link's content never changes (its address carries the SHA-256 of the content), so a device keeps
  // what it read until the link expires. Reloads and kiosks then open without the database.
  const saved=(()=>{
    let opening;
    function db(){
      if(!opening)opening=new Promise((resolve,reject)=>{
        const request=indexedDB.open("poseclub-links",1);
        request.onupgradeneeded=()=>request.result.createObjectStore("entries",{keyPath:"code"});
        request.onsuccess=()=>resolve(request.result);request.onerror=()=>{opening=null;reject(request.error);};
      });
      return opening;
    }
    async function run(mode,action){
      const tx=(await db()).transaction("entries",mode),r=action(tx.objectStore("entries"));
      return new Promise((resolve,reject)=>{tx.oncomplete=()=>resolve(r.result);tx.onabort=tx.onerror=()=>reject(tx.error||r.error);});
    }
    return {
      get:code=>run("readonly",s=>s.get(code)),
      put:row=>run("readwrite",s=>s.put(row)),
      async prune(){for(const row of await run("readonly",s=>s.getAll()))if(row.expires<=Date.now())await run("readwrite",s=>s.delete(row.code));}
    };
  })();
  let pruned=false;
  async function readEntry(code) {
    const match=tokenFormat.exec(code);
    if(!match)throw new Error("학생용 링크가 잘렸어요. 선생님이 보내 준 주소 전체를 다시 열어 주세요.");
    const [,slot,token,issued]=match;
    try{
      if(!pruned){pruned=true;await saved.prune();}
      const hit=await saved.get(code);
      if(hit&&hit.expires>Date.now()&&hit.expires===parseInt(issued,36)+life&&await digest(hit.raw)===token)
        return {entry:JSON.parse(hit.raw),expires:hit.expires};
    }catch{/* Without storage the link is read online as before. */}
    const response=await request("/booths/"+slot+"/snapshots/"+token+".json");
    const unavailable=()=>new Error("사용 기간이 지났거나 사라진 링크예요. 선생님께 새 링크를 받아 주세요.");
    if(response.status===401||response.status===403)throw unavailable();
    if(!response.ok)throw new Error("인터넷 연결을 확인한 뒤 다시 열어 주세요.");
    const packet=await response.json();
    if(!packet||packet.createdAt!==parseInt(issued,36))throw unavailable();
    const raw=parts.map(k=>packet[k]||"").join("");
    if(await digest(raw)!==token)throw new Error("프레임 정보를 확인하지 못했어요. 링크를 다시 받아 주세요.");
    const expires=packet.createdAt+life;
    saved.put({code,raw,expires}).catch(()=>{});
    return {entry:JSON.parse(raw),expires};
  }
  async function applyEntry(entry,printing) {
    const school=SchoolKit.validate(entry.school);
    const builtin=PrintStudio.themes.find(t=>!t.layout&&t.id===entry.theme);
    const picked=school.frames.find(f=>f.id===entry.theme&&(f.layout==="all"||f.layout===entry.layout));
    if(entry.version!==1||!PrintStudio.layouts.some(l=>l.id===entry.layout)||(!builtin&&!picked))
      throw new Error("이 링크의 사진 배치와 프레임을 읽을 수 없어요.");
    const c=entry.capture??{target:8,mode:"auto",timer:3};
    if(!Number.isInteger(c.target)||c.target<(PrintStudio.layoutBy(entry.layout).count??4)||c.target>8||
       !["auto","manual"].includes(c.mode)||![0,1,3,5,10].includes(c.timer)||
       (c.locked!==undefined&&typeof c.locked!=="boolean"))throw new Error("이 링크의 촬영 설정을 읽을 수 없어요.");
    if(!["off","device","desk"].includes(printing?.mode))throw new Error("이 링크의 인쇄 설정을 읽을 수 없어요.");
    const policy={mode:printing.mode};
    if(policy.mode==="desk")policy.desk=await PrintDesks.readRegistration(printing.desk);
    await SchoolKit.useProfile(school);
    return {layout:entry.layout,theme:entry.theme,printing:policy,capture:{target:c.target,mode:c.mode,timer:c.timer,locked:entry.kind==="school"||c.locked===true}};
  }
  const wrongKind=()=>new Error("이 화면에 맞는 링크를 다시 열어 주세요.");
  let lastSchool;
  async function publishSchool(profile,layout,theme,capture){
    const preset=snapshot(profile,layout,theme,{...capture,locked:true});
    const fingerprint=await digest(serialize(preset));
    if(lastSchool?.fingerprint===fingerprint&&lastSchool.expires>Date.now()+day)return lastSchool;
    const secret=Array.from(crypto.getRandomValues(new Uint8Array(20)),b=>b.toString(16).padStart(2,"0")).join("");
    const result=await storeEntry({...preset,kind:"school",operatorHash:await digest(secret)});
    const url=new URL("./print-desk.html",location.href);url.searchParams.set("school",result.code);url.hash=secret;
    lastSchool={url:url.href,expires:result.expires,fingerprint,bytes:result.bytes};
    return lastSchool;
  }
  async function openSchool(code,secret){
    const {entry,expires}=await readEntry(code);
    if(entry.kind!=="school"||!/^[a-f0-9]{40}$/.test(secret)||await digest(secret)!==entry.operatorHash)
      throw new Error("부서 운영 링크 전체를 다시 열어 주세요.");
    const settings=await applyEntry(entry,{mode:"off"});
    return {code,expires,...settings};
  }
  async function publishDepartment(school,desk){
    if(school.expires<=Date.now())throw new Error("학교 설정의 사용 기간이 지났어요. 새 부서 운영 링크를 받아 주세요.");
    const registration=PrintDesks.registration(desk);
    await PrintDesks.enabled(registration);
    const entry={version:1,kind:"department",schoolCode:school.code,desk:registration};
    const cacheKey="poseclub-department/"+school.code+"/"+registration.key;
    let saved;
    try{saved=localStorage.getItem(cacheKey);}catch{/* Storage is optional. */}
    if(saved&&tokenFormat.test(saved)&&saved.split(".")[1]===await digest(serialize(entry))){
      const expiry=parseInt(saved.split(".")[2],36)+life;
      if(Math.min(expiry,school.expires)>Date.now()){
        const url=new URL("./",location.href);url.searchParams.set("booth",saved);
        return {url:url.href,code:saved,expires:Math.min(expiry,school.expires)};
      }
    }
    const result=await storeEntry(entry);
    try{localStorage.setItem(cacheKey,result.code);}catch{/* The link still works. */}
    return {...result,expires:Math.min(result.expires,school.expires)};
  }
  async function open(code){
    const {entry}=await readEntry(code);
    if(entry.kind==="department"&&entry.version===1){
      const {entry:school}=await readEntry(entry.schoolCode);
      if(school.kind!=="school")throw wrongKind();
      return applyEntry(school,{mode:"desk",desk:entry.desk});
    }
    if(entry.kind!==undefined)throw wrongKind();
    return applyEntry(entry,entry.printing===undefined?{mode:"device"}:entry.printing);
  }
  // The board reads only the small department record, never the school's frames or fonts.
  async function departmentInfo(code){
    const {entry,expires}=await readEntry(code);
    if(entry.kind!=="department"||entry.version!==1)throw wrongKind();
    const parent=tokenFormat.exec(entry.schoolCode);
    const schoolExpires=parent?parseInt(parent[3],36)+life:0;
    if(schoolExpires<=Date.now())throw new Error("학교 설정의 사용 기간이 지났어요. 새 부서 운영 링크를 받아 주세요.");
    return {name:PrintDesks.registration(entry.desk).name,expires:Math.min(expires,schoolExpires)};
  }
  const departmentName=async code=>(await departmentInfo(code)).name;
  return {publish,open,publishSchool,openSchool,publishDepartment,departmentInfo,departmentName};
})();
