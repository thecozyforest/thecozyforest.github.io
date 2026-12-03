"use strict";

window.CaptionFonts = (() => {
  const choices = {auto:"사진관 기본", sans:"고딕", serif:"명조"};
  const maxBytes = 20 * 1024 * 1024;
  const idPattern = /^font-[a-f0-9]{64}$/;
  const faces = new Map();
  function unsupported() {
    throw new Error("글꼴을 열 수 없어요. TTF, OTF, WOFF 또는 WOFF2 파일을 골라 주세요.");
  }
  function checkBytes(bytes) {
    if (bytes.length < 12 || bytes.length > maxBytes) unsupported();
    const signature = new DataView(bytes.buffer,bytes.byteOffset,4).getUint32(0);
    // TrueType, Apple TrueType, OpenType/CFF, WOFF, WOFF2.
    if (![0x00010000,0x74727565,0x4f54544f,0x774f4646,0x774f4632].includes(signature)) unsupported();
  }
  async function fileId(bytes) {
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
    return "font-" + Array.from(hash,n=>n.toString(16).padStart(2,"0")).join("");
  }
  function validate(list,selected) {
    if (!Array.isArray(list)) throw new Error("학교 글꼴 목록을 읽을 수 없어요.");
    const ids = new Set(Object.keys(choices));
    const fonts = list.map(font => {
      if (!font || typeof font.id!=="string" || !idPattern.test(font.id) || ids.has(font.id) ||
          typeof font.name!=="string" || !font.name.trim() || font.name.length>100 ||
          typeof font.data!=="string" || !font.data.length || font.data.length>Math.ceil(maxBytes/3)*4) {
        throw new Error("학교 글꼴의 이름이나 파일을 확인해 주세요.");
      }
      ids.add(font.id);
      return {id:font.id,name:font.name.trim(),data:font.data};
    });
    if (!ids.has(selected)) throw new Error("선택한 글꼴이 설정 파일에 없어요.");
    return fonts;
  }
  async function register(font,bytes) {
    if (faces.get(font.id)?.data===font.data) return;
    let face;
    try {
      face = new FontFace(font.id,bytes);
      await face.load();
    } catch { unsupported(); }
    document.fonts.add(face);
    faces.set(font.id,{data:font.data,face});
  }
  async function prepare(fonts) {
    for (const font of fonts) {
      if (faces.get(font.id)?.data===font.data) continue;
      let raw;
      try { raw=atob(font.data); } catch { unsupported(); }
      const bytes=new Uint8Array(raw.length);
      for (let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
      checkBytes(bytes);
      if (font.id!==await fileId(bytes)) throw new Error("설정 파일 속 글꼴 데이터가 달라졌어요. 다시 내보낸 파일을 골라 주세요.");
      await register(font,bytes);
    }
  }
  function retain(fonts) {
    const keep = new Set(fonts.map(font=>font.id));
    for (const [id,asset] of faces) {
      if (keep.has(id)) continue;
      document.fonts.delete(asset.face);
      faces.delete(id);
    }
  }
  async function upload(file,fonts) {
    if (!file.size || file.size>maxBytes) throw new Error("한 파일에 20MB 이하인 글꼴을 골라 주세요.");
    const bytes=new Uint8Array(await file.arrayBuffer());
    checkBytes(bytes);
    const id=await fileId(bytes);
    const existing=fonts.find(font=>font.id===id);
    if (existing) return existing;
    const base=Array.from(file.name.replace(/\.[^.]+$/,"").trim()||"학교 글꼴").slice(0,44).join("");
    let name=base, suffix=2;
    const names=new Set([...Object.values(choices),...fonts.map(font=>font.name)]);
    while (names.has(name)) name=base+" ("+(suffix++)+")";
    const data=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onerror=()=>reject(new Error("글꼴 파일을 읽지 못했어요."));
      reader.onload=()=>resolve(reader.result.slice(reader.result.indexOf(",")+1));
      reader.readAsDataURL(file);
    });
    const font={id,name,data};
    await register(font,bytes);
    return font;
  }
  function style(id,size,customText) {
    const sans='"Studio Sans","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    switch (id) {
      case "serif": return "700 "+size+'px "Studio Myeongjo",Batang,serif';
      case "sans": return "650 "+size+"px "+sans;
      case undefined:
      case "auto": return customText ? "650 "+size+"px "+sans : "italic 700 "+size+'px Georgia,"Times New Roman",serif';
      default: return '400 '+size+'px "'+id+'",'+sans;
    }
  }
  return {choices,validate,prepare,retain,upload,style};
})();
