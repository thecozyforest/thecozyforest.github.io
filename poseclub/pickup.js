"use strict";

/* The fragment carries the AES key. The database sees its hash and ciphertext. */
window.PhotoPickup = (() => {
  const base = "https://poseclub-school-booth-default-rtdb.asia-southeast1.firebasedatabase.app";
  const ttl = 10 * 60 * 1000;
  const smallLimit = 2 * 1024 * 1024, largeLimit = 12 * 1024 * 1024;
  const splitAt = 8 * 1024 * 1024;
  const slotPattern = /^(s[0-7][0-9a-f]|l(0[0-9a-f]|1[0-7]))$/;
  const timeStamp = {".sv":"timestamp"};

  function request(path, options = {}) {
    return fetch(base + path, {cache:"no-store", credentials:"omit", referrerPolicy:"no-referrer", ...options});
  }
  function update(changes) {
    return request("/.json?print=silent", {
      method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify(changes)
    });
  }
  async function occupancy() {
    const response = await request("/occupancy.json");
    if (!response.ok) throw new Error("QR 서비스를 열 수 없어요.");
    return {slots:await response.json() || {}, now:Date.parse(response.headers.get("date")) || Date.now()};
  }
  function remove(slots) {
    const changes = {};
    for (const slot of slots) {
      changes["entries/"+slot] = null;
      changes["occupancy/"+slot] = null;
    }
    return update(changes);
  }
  async function tidy() {
    const {slots,now} = await occupancy();
    const expired = Object.keys(slots).filter(slot => slotPattern.test(slot) && slots[slot] + ttl < now);
    if (expired.length) await remove(expired);
  }
  function encodeKey(bytes) {
    return btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replaceAll("=","");
  }
  function decode(text) {
    const raw = atob(text.replaceAll("-","+").replaceAll("_","/"));
    const bytes = new Uint8Array(raw.length);
    for (let i=0;i<raw.length;i++) bytes[i] = raw.charCodeAt(i);
    return bytes;
  }
  function asBase64(blob) {
    return new Promise((resolve,reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(",")+1));
      reader.readAsDataURL(blob);
    });
  }
  async function lookup(bytes) {
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
    return Array.from(hash,byte => byte.toString(16).padStart(2,"0")).join("");
  }
  function availableSlots(prefix,count,slots,now) {
    const list = Array.from({length:count},(_,i) => prefix+i.toString(16).padStart(2,"0"));
    const start = crypto.getRandomValues(new Uint16Array(1))[0] % count;
    const rotated = list.slice(start).concat(list.slice(0,start));
    return rotated.filter(slot => !slots[slot] || slots[slot]+ttl <= now);
  }
  const pause = ms => new Promise(resolve => setTimeout(resolve,ms));
  // wait.update(seconds) shows that the photo is queued; wait.active() turns false when the student closes it.
  async function storePhoto(blob, desk, wait = {}) {
    const sizeForSlot=blob.size+(desk?256:0);
    if (sizeForSlot>largeLimit) throw new Error("사진이 커서 전송할 수 없어요. 기기에 PNG로 저장해 주세요.");
    const bytes = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await crypto.subtle.importKey("raw",bytes,"AES-GCM",false,["encrypt"]);
    const encrypted = await crypto.subtle.encrypt({name:"AES-GCM",iv},key,await blob.arrayBuffer());
    let payload = [iv,encrypted], hash, pin;
    if(desk){
      const publicKey = await crypto.subtle.importKey("spki",decode(desk.key),{name:"RSA-OAEP",hash:"SHA-256"},false,["encrypt"]);
      const wrapped = await crypto.subtle.encrypt("RSA-OAEP", publicKey, bytes);
      pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 100000000).padStart(8,"0");
      hash = await ticketLookup(desk.key,pin);
      payload = [iv,wrapped,encrypted];
    }else hash = await lookup(bytes);
    const text = await asBase64(new Blob(payload));
    const record = {createdAt:timeStamp,lookup:hash,payload:{[hash]:{a:text.slice(0,splitAt),b:text.slice(splitAt)}}};
    // Only the two timestamp fields and the matching encrypted record can be created together.
    // When every slot is busy at a crowded event, wait for the next one to free up instead of failing.
    const deadline = Date.now()+180000;
    for (let round=0;;round++) {
      if (wait.active && !wait.active()) throw new Error("cancelled");
      const {slots,now} = await occupancy();
      const small = sizeForSlot<=smallLimit;
      const candidates = small ? availableSlots("s",128,slots,now) : [];
      candidates.push(...availableSlots("l",24,slots,now));
      if (!candidates.length) {
        const busy = Object.keys(slots).filter(slot => slotPattern.test(slot) && (small || slot[0]==="l"));
        const soonest = Math.max(0,Math.min(...busy.map(slot => slots[slot]+ttl-now)));
        const gap = Math.min(15000,soonest+1500);
        if (Date.now()+gap>deadline) throw new Error("지금 사진을 보내려는 사람이 아주 많아요. 사진 저장으로 먼저 간직하고 조금 뒤 다시 눌러 주세요.");
        wait.update?.(Math.ceil(soonest/1000));
        for (let waited=0;waited<gap;waited+=500) {
          if (wait.active && !wait.active()) throw new Error("cancelled");
          await pause(500);
        }
        continue;
      }
      const slot = candidates[0];
      const retry = async () => { if (round>=12) throw new Error("사진을 보내는 요청이 겹쳤어요. 다시 눌러 주세요."); await pause(200+Math.random()*800); };
      if (slots[slot] && !(await remove([slot])).ok) { await retry(); continue; }
      const response = await update({["entries/"+slot]:record,["occupancy/"+slot]:timeStamp});
      if (response.status===401 || response.status===403) { await retry(); continue; }
      if (!response.ok) throw new Error("QR 사진을 올리지 못했어요.");
      setTimeout(() => remove([slot]).catch(()=>{}),ttl+2000);
      if(desk){
        const number=parseInt(slot.slice(1),16)+(slot[0]==="l"?128:0);
        const ticket=String(number).padStart(3,"0")+"-"+pin.slice(0,4)+"-"+pin.slice(4);
        return {ticket,expiresAt:now+ttl};
      }
      const url = new URL("./receive.html",location.href);
      url.hash = slot+"."+encodeKey(bytes);
      return {url:url.href,expiresAt:now+ttl};
    }
  }
  function ticketLookup(publicKey,pin) {
    return lookup(new TextEncoder().encode("poseclub-print-v1/"+publicKey+"/"+pin));
  }
  async function fetchCipher(slot,hash) {
    const response = await request("/entries/"+slot+"/payload/"+hash+".json");
    if (response.status===401 || response.status===403) throw new Error("expired");
    if (!response.ok) throw new Error("network");
    const packet = await response.json();
    if (!packet) throw new Error("expired");
    return decode(packet.a+packet.b);
  }
  async function openPng(bytes,iv,cipher) {
    const key = await crypto.subtle.importKey("raw",bytes,"AES-GCM",false,["decrypt"]);
    const png = await crypto.subtle.decrypt({name:"AES-GCM",iv},key,cipher);
    // Photos are sent as high-quality JPEG to save transfer; older booths sent PNG.
    const signature = new Uint8Array(png,0,8);
    if ([137,80,78,71,13,10,26,10].every((n,i) => signature[i]===n)) return new Blob([png],{type:"image/png"});
    if (signature[0]===0xff && signature[1]===0xd8 && signature[2]===0xff) return new Blob([png],{type:"image/jpeg"});
    throw new Error("invalid");
  }
  async function receive(fragment) {
    const [slot,secret,...extra] = fragment.split(".");
    if (extra.length || !slotPattern.test(slot) || !/^[A-Za-z0-9_-]{43}$/.test(secret||"")) throw new Error("invalid");
    const bytes=decode(secret), cipher=await fetchCipher(slot,await lookup(bytes));
    return openPng(bytes,cipher.subarray(0,12),cipher.subarray(12));
  }
  async function receiveTicket(desk,ticket) {
    if(!/^\d{11}$/.test(ticket))throw new Error("invalid");
    const n=Number(ticket.slice(0,3));
    if(n>=152)throw new Error("invalid");
    const slot=(n<128?"s":"l")+(n<128?n:n-128).toString(16).padStart(2,"0");
    const cipher=await fetchCipher(slot,await ticketLookup(desk.key,ticket.slice(3)));
    const raw=await crypto.subtle.decrypt("RSA-OAEP",desk.privateKey,cipher.subarray(12,268));
    return openPng(raw,cipher.subarray(0,12),cipher.subarray(268));
  }
  return {publish:(blob,wait)=>storePhoto(blob,null,wait),issueTicket:storePhoto,receive,receiveTicket,tidy};
})();
