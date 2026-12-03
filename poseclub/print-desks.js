"use strict";
window.PrintDesks=(()=>{
  let connection;
  function database(){
    if(!connection)connection=new Promise((resolve,reject)=>{
      const request=indexedDB.open("poseclub-print-desks",1);
      request.onupgradeneeded=()=>{
        request.result.createObjectStore("desks",{keyPath:"key"});
        request.result.createObjectStore("completed",{keyPath:"id"});
      };
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>{connection=null;reject(request.error);};
    });
    return connection;
  }
  async function access(store,mode,action){
    const db=await database();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(store,mode),req=action(tx.objectStore(store));
      tx.oncomplete=()=>resolve(req.result);
      tx.onabort=()=>reject(tx.error||new Error("storage"));
    });
  }
  const list=()=>access("desks","readonly",store=>store.getAll());
  const get=key=>access("desks","readonly",store=>store.get(key));
  const save=desk=>access("desks","readwrite",store=>store.put(desk));
  const base="https://poseclub-school-booth-default-rtdb.asia-southeast1.firebasedatabase.app/printStations/";
  const hex=bytes=>Array.from(bytes,n=>n.toString(16).padStart(2,"0")).join("");
  async function tagOf(key){return hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(key))));}
  async function readSwitch(slot){
    const res=await fetch(base+slot+"/public.json",{cache:"no-store",credentials:"omit"});
    if(!res.ok)throw new Error("출력대 상태를 확인하지 못했어요. 인터넷 연결을 확인해 주세요.");
    return {row:await res.json(),now:Date.parse(res.headers.get("date"))||Date.now()};
  }
  const month=30*86400000;
  function expiredError(){
    const error=new Error("이 출력대 연결이 만료됐어요. 담당자에게 알려 주세요.");error.code="expired";return error;
  }
  async function enabled(desk){
    const {row,now}=await readSwitch(desk.station);
    if(!row||row.tag!==await tagOf(desk.key)||row.updatedAt+month<=now)throw expiredError();
    return row.enabled===true;
  }
  // Opening the desk page keeps a desk alive for another 30 days without changing its print switch.
  async function renew(desk){
    const {row,now}=await readSwitch(desk.station);
    const mine=!!row&&row.tag===await tagOf(desk.key), live=!!row&&row.updatedAt+month>now;
    if(mine&&live&&row.updatedAt+86400000>now)return {...desk,enabled:row.enabled===true};
    if(live&&!mine)throw expiredError();
    try{return await setEnabled(desk,mine&&live?row.enabled===true:desk.enabled);}
    catch{throw expiredError();}
  }
  async function writeSwitch(desk,tag,on){
    const stamp={".sv":"timestamp"};
    return fetch(base+desk.station+".json?print=silent",{method:"PUT",credentials:"omit",cache:"no-store",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({owner:desk.admin,proof:{[desk.admin]:stamp},public:{tag,enabled:on,updatedAt:stamp}})});
  }
  async function setEnabled(desk,on){
    const res=await writeSwitch(desk,await tagOf(desk.key),on);
    if(!res.ok)throw new Error("출력대 상태를 바꾸지 못했어요. 연결 상태와 출력대 등록을 확인해 주세요.");
    const next={...desk,enabled:on};await save(next);return next;
  }
  function registration(desk){
    if(typeof desk?.name!=="string"||!desk.name.trim()||desk.name.length>32||!(/^[A-Za-z0-9_-]{392}$/).test(desk.key||""))throw new Error("출력대 연결 파일을 확인해 주세요.");
    if(typeof desk.station!=="string"||!/^[0-9a-f]{2}$/.test(desk.station))throw new Error("출력대 연결 파일을 확인해 주세요.");
    return {name:desk.name.trim(),key:desk.key,station:desk.station};
  }
  async function readRegistration(desk){
    const info=registration(desk);
    const raw=atob(info.key.replaceAll("-","+").replaceAll("_","/"));
    const key=await crypto.subtle.importKey("spki",Uint8Array.from(raw,c=>c.charCodeAt(0)),{name:"RSA-OAEP",hash:"SHA-256"},false,["encrypt"]);
    if(key.algorithm.modulusLength!==2048)throw new Error("출력대 연결 파일을 확인해 주세요.");
    return info;
  }
  async function create(name){
    const pair=await crypto.subtle.generateKey({name:"RSA-OAEP",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},false,["encrypt","decrypt"]);
    const bytes=new Uint8Array(await crypto.subtle.exportKey("spki",pair.publicKey));
    const key=btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
    const tag=await tagOf(key),start=parseInt(tag.slice(0,2),16);
    const admin=hex(crypto.getRandomValues(new Uint8Array(32)));
    for(let i=0;i<256;i++){
      const station=((start+i)%256).toString(16).padStart(2,"0"),{row,now}=await readSwitch(station);
      if(row&&row.updatedAt+month>now)continue;
      const desk={...registration({key,name,station}),admin,privateKey:pair.privateKey,enabled:true};
      const res=await writeSwitch(desk,tag,true);
      if(res.status===401||res.status===403){
        const latest=await readSwitch(station);
        if(latest.row&&latest.row.updatedAt+month>latest.now)continue;
        throw new Error("출력대 등록이 승인되지 않았어요. 잠시 뒤 다시 시도해 주세요.");
      }
      if(!res.ok)throw new Error("출력대를 등록하지 못했어요. 인터넷 연결을 확인해 주세요.");
      await save(desk);return desk;
    }
    throw new Error("현재 등록할 수 있는 출력대가 가득 찼어요.");
  }
  const completed=(key,ticket)=>access("completed","readonly",s=>s.get(key+"/"+ticket)).then(row=>!!row&&row.until>Date.now());
  async function complete(key,ticket){
    await access("completed","readwrite",s=>s.put({id:key+"/"+ticket,until:Date.now()+600000}));
  }
  async function clearExpired(){
    const db=await database(),tx=db.transaction("completed","readwrite"),cursor=tx.objectStore("completed").openCursor();
    cursor.onsuccess=()=>{const row=cursor.result;if(!row)return;if(row.value.until<=Date.now())row.delete();row.continue();};
  }
  return {list,get,create,enabled,renew,setEnabled,registration,readRegistration,completed,complete,clearExpired};
})();
