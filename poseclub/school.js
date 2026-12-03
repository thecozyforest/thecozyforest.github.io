"use strict";

/* The school profile carries its frame artwork and caption fonts between devices. */
window.SchoolKit = (() => {
  const defaults = {version:1, brand:{name:"Pose Club",title:"네컷 사진관",printName:"Pose Club",accent:"#722b3d",logo:"",captionFont:"auto"}, frames:[], fonts:[]};
  const patterns = {plain:"단색",check:"체크",star:"별",flower:"꽃",clover:"클로버",heart:"하트",film:"필름 구멍"};
  const layouts = ["vertical","horizontal","grid","focus","duo-v","duo-h"];
  const reserved = new Set(["milk","black","cherry","cobalt","lilac","clover","peach","film"]);
  const maxProfile = 64 * 1024 * 1024;
  const maxPng = 4 * 1024 * 1024;
  const key = new URL(".",location.href).pathname;
  let current=structuredClone(defaults), art=new Map(), serverTag="", localRev=0, database;
  const clone = value => structuredClone(value);
  const fail = message => {throw new Error(message);};
  const cleanText = (s,max,label) => {
    if(typeof s!=="string" || !s.trim() || [...s.trim()].length>max)fail(label+"을(를) 1~"+max+"자로 입력해 주세요.");
    return s.trim();
  };
  const color = value => {
    if(typeof value!=="string" || !/^#[\da-f]{6}$/i.test(value))fail("색상은 # 뒤에 여섯 자리로 입력해 주세요.");
    return value.toLowerCase();
  };
  function pngData(value) {
    if(value===undefined||value==="")return "";
    if(typeof value!=="string" || value.length>maxPng*4/3+100 || !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(value))fail("프레임과 로고에는 4MB 이하 PNG를 사용할 수 있어요.");
    const head=atob(value.slice(22,54)),view=new DataView(Uint8Array.from(head,c=>c.charCodeAt(0)).buffer);
    if(head.slice(12,16)!=="IHDR"||view.getUint32(16)*view.getUint32(20)>16000000)fail("PNG의 크기를 줄여 주세요. 최대 1,600만 화소예요.");
    return value;
  }
  function cleanBrand(value={}) {
    if(!value || typeof value!=="object")fail("사진관 정보의 형식을 확인해 주세요.");
    const b={...defaults.brand,...value};
    return {name:cleanText(b.name,24,"사진관 이름"),title:cleanText(b.title,32,"첫 화면 제목"),printName:cleanText(b.printName,22,"사진 하단 문구"),accent:color(b.accent),logo:pngData(b.logo),captionFont:b.captionFont};
  }
  function validate(value) {
    if(!value || value.version!==1 || !Array.isArray(value.frames))fail("포즈클럽에서 내보낸 버전 1 설정 파일을 골라 주세요.");
    const ids=new Set(reserved);
    const frames=value.frames.map(f=>{
      if(!f || typeof f.id!=="string" || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(f.id) || ids.has(f.id))fail("겹치거나 잘못된 프레임 ID가 있어요.");
      ids.add(f.id);
      if(!Object.hasOwn(patterns,f.pattern))fail("지원하지 않는 프레임 무늬예요.");
      const layout=f.layout||"all", overlay=pngData(f.overlay);
      if(layout!=="all"&&!layouts.includes(layout) || overlay&&layout==="all")fail("그림 프레임에는 적용할 사진 배치 한 가지를 지정해 주세요.");
      return {id:f.id,name:cleanText(f.name,18,"프레임 이름"),paper:color(f.paper),ink:color(f.ink),accent:color(f.accent),pattern:f.pattern,layout,overlay};
    });
    const brand=cleanBrand(value.brand);
    const fonts=CaptionFonts.validate(value.fonts??[],brand.captionFont);
    const result={version:1,brand,frames,fonts};
    if(new Blob([JSON.stringify(result)]).size>maxProfile)fail("학교 설정이 64MB를 넘어요. 사용하지 않는 글꼴이나 프레임을 줄여 주세요.");
    return result;
  }
  function decode(data) {
    const image=new Image();image.src=data;return image.decode().then(()=>image).catch(()=>fail("PNG를 열 수 없어요. 원본 그림 파일을 다시 골라 주세요."));
  }
  async function prepare(raw) {
    const value=validate(raw), map=new Map();
    for(const data of new Set([value.brand.logo,...value.frames.map(f=>f.overlay)].filter(Boolean)))map.set(data,art.get(data)||await decode(data));
    await CaptionFonts.prepare(value.fonts);
    await document.fonts.load(CaptionFonts.style(value.brand.captionFont,32,value.brand.printName!=="Pose Club"),value.brand.printName);
    return {value,map};
  }
  function db() {
    if(database)return database;
    database=new Promise((resolve,reject)=>{
      const request=indexedDB.open("pose-club-school-settings",1);
      request.onupgradeneeded=()=>request.result.createObjectStore("profiles");
      request.onsuccess=()=>{const d=request.result;d.onversionchange=()=>{d.close();database=undefined;};resolve(d);};
      request.onerror=()=>reject(request.error);
    });
    return database;
  }
  async function browserRecord() {
    const d=await db();
    return new Promise((resolve,reject)=>{const req=d.transaction("profiles").objectStore("profiles").get(key);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
  }
  async function writeBrowser(value) {
    const d=await db();
    return new Promise((resolve,reject)=>{
      const tx=d.transaction("profiles","readwrite"),store=tx.objectStore("profiles"),req=store.get(key);
      let conflict=false;
      req.onsuccess=()=>{
        if((req.result?.revision||0)!==localRev){conflict=true;tx.abort();return;}
        store.put({revision:localRev+1,value},key);
      };
      tx.oncomplete=()=>{localRev++;resolve();};
      tx.onabort=()=>reject(new Error(conflict?"다른 창에서 설정이 바뀌었어요. 새로고침한 뒤 다시 적용해 주세요.":"브라우저에 저장하지 못했어요. 저장 공간이나 비공개 모드를 확인해 주세요."));
    });
  }
  async function readDefaults() {
    if(!/^https?:$/.test(location.protocol))return defaults;
    const r=await fetch("./school-config.json",{cache:"no-store"});
    if(r.status===404)return defaults;
    if(!r.ok)fail("사진관 기본 설정을 읽지 못했어요.");
    if(r.headers.get("X-Pose-Profile")==="classroom")serverTag=r.headers.get("ETag")||"";
    return r.json();
  }
  async function load() {
    const base=await readDefaults();
    let raw=base;
    if(!serverTag){
      let record;
      try{record=await browserRecord();}catch{/* Reading the published defaults still works. */}
      if(record){raw=record.value;localRev=record.revision;}
    }
    await useProfile(raw);
  }
  async function useProfile(raw) {
    const loaded=await prepare(raw);
    current=loaded.value;art=loaded.map;
  }
  async function save(raw) {
    const loaded=await prepare(raw);
    if(serverTag){
      const r=await fetch("./api/school-profile",{method:"PUT",headers:{"Content-Type":"application/json","If-Match":serverTag},body:JSON.stringify(loaded.value)});
      if(r.status===409)fail("다른 창에서 설정이 바뀌었어요. 새로고침한 뒤 다시 적용해 주세요.");
      if(!r.ok)fail("교실 PC에 설정을 저장하지 못했어요. 실행 파일이 쓰기 가능한 폴더에 있는지 확인해 주세요.");
      serverTag=r.headers.get("ETag")||serverTag;
    }else await writeBrowser(loaded.value);
    current=loaded.value;art=loaded.map;
  }
  function applyBrand(brand) {
    const hex=brand.accent;
    const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
    // Keep white button text legible even when a school chooses pastel colors.
    const lum=nums=>nums.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
    const accessible=[...rgb];while(lum(accessible)>.18)for(let i=0;i<3;i++)accessible[i]=Math.floor(accessible[i]*.97);
    const root=document.documentElement.style;
    root.setProperty("--blue","rgb("+accessible.join(",")+")");
    root.setProperty("--blue-dark","rgb("+accessible.map(v=>Math.round(v*.82)).join(",")+")");
    root.setProperty("--soft","rgb("+rgb.map(v=>Math.round(v*.11+255*.89)).join(",")+")");
    if(hex!==defaults.brand.accent)root.setProperty("--board-color","rgb("+rgb.map(v=>Math.round(v*.18+255*.82)).join(",")+")");
    else root.removeProperty("--board-color");
    for(const b of document.querySelectorAll(".brand")){
      b.setAttribute("aria-label",brand.name);
      const span=b.querySelector("span"),img=b.querySelector("img");
      if(span)span.textContent=brand.name;
      if(img){img.src=brand.logo||"./assets/camera.svg";img.classList.toggle("custom-logo",!!brand.logo);}
    }
  }
  async function upload(file,kind,maxSide) {
    if(!file || file.size>maxPng)fail("4MB 이하 PNG 파일을 골라 주세요.");
    const bytes=new Uint8Array(await file.slice(0,24).arrayBuffer());
    if(bytes.length<24 || ![137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))fail("PNG 파일을 골라 주세요.");
    const head=new DataView(bytes.buffer);
    if(head.getUint32(16)*head.getUint32(20)>16000000)fail("그림을 1,600만 화소 이하로 줄여 주세요.");
    const url=URL.createObjectURL(file);
    try{
      const img=await decode(url),c=document.createElement("canvas");
      const scale=Math.min(1,maxSide/Math.max(img.naturalWidth,img.naturalHeight));
      c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));
      c.getContext("2d").drawImage(img,0,0,c.width,c.height);
      if(kind==="overlay"){
        const test=document.createElement("canvas");test.width=test.height=64;const g=test.getContext("2d",{willReadFrequently:true});g.drawImage(c,0,0,64,64);
        const pix=g.getImageData(0,0,64,64).data;let transparent=false;
        for(let i=3;i<pix.length;i+=4)if(pix[i]<245){transparent=true;break;}
        if(!transparent)fail("사진이 보일 자리가 필요해요. 그 부분을 투명하게 만든 PNG를 골라 주세요.");
      }
      const data=pngData(c.toDataURL("image/png"));return {data,image:await decode(data)};
    }finally{URL.revokeObjectURL(url);}
  }
  function download(blob,name) {
    const url=URL.createObjectURL(blob),a=document.createElement("a");a.download=name;a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  async function readImport(file) {
    if(!file || file.size>maxProfile)fail("64MB 이하 학교 설정 JSON 파일을 골라 주세요.");
    let raw;try{raw=JSON.parse((await file.text()).replace(/^\uFEFF/,""));}catch{fail("JSON을 읽지 못했어요. 내보낸 설정 파일을 확인해 주세요.");}
    return (await prepare(raw)).value;
  }
  return {patterns,defaults:()=>clone(defaults),profile:()=>clone(current),get classroom(){return !!serverTag;},image:data=>art.get(data),load,useProfile,save,applyBrand,upload,download,readImport,cleanBrand,validate};
})();
