"use strict";

window.startSchoolEditor = function ({getSetup,getPhotos,onChange,notify}) {
  const K=window.SchoolKit, P=window.PrintStudio, el=id=>document.getElementById(id);
  const dialog=el("customDialog");
  let draft, frame, overlayImage, existing=false, working=false;

  function options(select, choices) {
    for(const [value,label] of choices)select.add(new Option(label,value));
  }
  options(el("framePattern"),Object.entries(K.patterns));
  options(el("frameLayout"),[["all","모든 배치"],...P.layouts.map(l=>[l.id,l.name])]);
  function message(text="",error=false) {
    const p=el("customStatus");p.hidden=!text;p.textContent=text;p.classList.toggle("error",error);
  }
  async function run(action) {
    if(working)return;
    working=true;
    for(const form of [el("brandForm"),el("frameForm")])form.inert=true;
    try{await action();}catch(err){message(err.message||"변경사항을 적용하지 못했어요.",true);}
    finally{working=false;for(const form of [el("brandForm"),el("frameForm")])form.inert=false;}
  }
  function show(title,brandMode) {
    message();el("customTitle").textContent=title;el("brandForm").hidden=!brandMode;el("frameForm").hidden=brandMode;
    if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
  }
  el("customClose").onclick=()=>{if(!working)dialog.close();};
  dialog.addEventListener("cancel",e=>{if(working)e.preventDefault();});
  dialog.addEventListener("close",()=>{
    if(!dialog.open){CaptionFonts.retain(K.profile().fonts);draft=null;}
  });
  const currentLayout=()=>el("frameLayout").value==="all"?getSetup().layout:el("frameLayout").value;

  function previewFont() {
    const sample=el("brandPrint").value.trim()||"우리 학교 네 컷";
    const id=el("captionFont").value;
    const output=el("captionFontPreview");
    output.textContent=sample;
    output.style.font=CaptionFonts.style(id,29,sample!=="Pose Club");
    el("removeCaptionFont").hidden=!draft.fonts.some(font=>font.id===id);
  }
  function fontChoices() {
    const select=el("captionFont");
    select.replaceChildren();
    options(select,Object.entries(CaptionFonts.choices));
    options(select,draft.fonts.map(font=>[font.id,font.name]));
    select.value=draft.brand.captionFont;
    previewFont();
  }
  function brandFields() {
    const b=draft.brand;el("brandName").value=b.name;el("brandTitle").value=b.title;el("brandPrint").value=b.printName;
    el("brandAccent").value=b.accent;el("logoPreview").src=b.logo||"./assets/camera.svg";el("logoClear").hidden=!b.logo;
    fontChoices();
  }
  function readBrand() {
    return K.cleanBrand({name:el("brandName").value,title:el("brandTitle").value,printName:el("brandPrint").value,accent:el("brandAccent").value,logo:draft.brand.logo,captionFont:el("captionFont").value});
  }
  el("brandPrint").addEventListener("input",previewFont);
  el("captionFont").onchange=()=>{
    draft.brand.captionFont=el("captionFont").value;
    previewFont();
    message();
  };
  el("captionFontFile").onchange=e=>{
    const file=e.target.files[0];e.target.value="";if(!file)return;
    run(async()=>{
      const font=await CaptionFonts.upload(file,draft.fonts);
      const alreadyAdded=draft.fonts.some(item=>item.id===font.id);
      const fonts=alreadyAdded?draft.fonts:[...draft.fonts,font];
      const brand={...draft.brand,captionFont:font.id};
      K.validate({...draft,fonts,brand});
      draft.fonts=fonts;draft.brand=brand;fontChoices();
      message(alreadyAdded?"목록에 있는 같은 글꼴을 선택했어요.":"글꼴을 추가했어요. 문구를 확인하고 설정 적용을 눌러 주세요.");
    });
  };
  el("removeCaptionFont").onclick=()=>{
    draft.fonts=draft.fonts.filter(font=>font.id!==el("captionFont").value);
    draft.brand.captionFont="auto";fontChoices();
    message("목록에서 뺐어요. 설정 적용을 누르면 저장돼요.");
  };
  el("schoolButton").onclick=()=>{
    draft=K.profile();brandFields();
    el("storageHint").textContent=K.classroom?"이 PC에서 적용하면 다음에 교실 실행판을 열 때도 같은 설정을 써요.":"이 브라우저에 저장해요. 다른 기기에도 적용하려면 학교 설정 파일을 내보내세요.";
    el("importSummary").hidden=true;show("사진관 설정",true);
  };
  el("logoFile").onchange=e=>{
    const file=e.target.files[0];e.target.value="";if(!file)return;
    run(async()=>{const result=await K.upload(file,"logo",256);draft.brand.logo=result.data;el("logoPreview").src=result.data;el("logoClear").hidden=false;message("로고를 골랐어요. 설정 적용을 누르면 저장돼요.");});
  };
  el("logoClear").onclick=()=>{draft.brand.logo="";el("logoPreview").src="./assets/camera.svg";el("logoClear").hidden=true;};
  el("configExport").onclick=()=>run(async()=>{
    if(!el("brandForm").reportValidity())return;
    draft.brand=readBrand();
    K.download(new Blob([JSON.stringify(K.validate(draft))],{type:"application/json"}),"school-config.json");
    message("학교 설정 파일을 내보냈어요.");
  });
  el("configImport").onchange=e=>{
    const file=e.target.files[0];e.target.value="";if(!file)return;
    run(async()=>{
      draft=await K.readImport(file);brandFields();const p=el("importSummary");
      p.textContent="‘"+draft.brand.name+"’ 설정을 읽었어요. 프레임 "+draft.frames.length+"개와 추가 글꼴 "+draft.fonts.length+"개가 있어요. 설정 적용을 누르면 이 파일로 바꿔요.";
      p.hidden=false;message();
    });
  };
  el("brandForm").onsubmit=e=>{
    e.preventDefault();
    run(async()=>{draft.brand=readBrand();await K.save(draft);onChange({});dialog.close();notify("사진관 설정을 적용했어요.");});
  };

  function readFrame() {
    frame.name=el("frameName").value.trim();frame.paper=el("framePaper").value;frame.ink=el("frameInk").value;
    frame.accent=el("frameAccent").value;frame.pattern=el("framePattern").value;frame.layout=el("frameLayout").value;
  }
  function drawFrame() {
    readFrame();
    if(frame.overlay&&frame.layout==="all"){frame.layout=getSetup().layout;el("frameLayout").value=frame.layout;}
    const layout=P.layoutBy(currentLayout());
    P.print(el("frameCanvas"),getPhotos(),{layout:layout.id,themeOverride:frame,overlayImage,date:new Date()},480);
    el("artHint").textContent=layout.name+" 도안 · "+layout.w+" × "+layout.h+" px. 도안 비율에 맞추면 사진 칸이 정확히 맞아요.";
    el("overlayClear").hidden=!frame.overlay;
  }
  function openFrame(edit) {
    draft=K.profile();const setup=getSetup(),source=P.themeBy(setup.theme);
    existing=edit&&draft.frames.some(f=>f.id===source.id);
    frame=existing?{...source}:{id:"f-"+Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>v.toString(16).padStart(2,"0")).join(""),name:"",paper:source.paper,ink:source.ink,accent:source.accent,pattern:source.pattern,layout:"all",overlay:""};
    overlayImage=K.image(frame.overlay);el("frameName").value=frame.name;el("frameName").placeholder="예) 우리 반 봄 축제";
    el("framePaper").value=frame.paper;el("frameInk").value=frame.ink;el("frameAccent").value=frame.accent;
    el("framePattern").value=frame.pattern;el("frameLayout").value=frame.layout;el("artOptions").open=!!frame.overlay||frame.layout!=="all";
    el("frameDelete").hidden=!existing;el("deletePrompt").hidden=true;
    show(existing?"프레임 수정":"프레임 추가",false);drawFrame();
  }
  el("addCustom").onclick=()=>openFrame(false);el("editCustom").onclick=()=>openFrame(true);
  for(const id of ["frameName","framePaper","frameInk","frameAccent","framePattern","frameLayout"])el(id).addEventListener("input",drawFrame);
  el("templateDownload").onclick=()=>run(async()=>{
    readFrame();const layout=P.layoutBy(currentLayout()),canvas=document.createElement("canvas");
    P.template(canvas,layout.id,frame);const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
    if(!blob)throw new Error("도안을 만들지 못했어요.");
    K.download(blob,"poseclub-"+layout.id+"-"+layout.w+"x"+layout.h+".png");message("사진 칸이 투명한 도안을 저장했어요.");
  });
  el("overlayFile").onchange=e=>{
    const file=e.target.files[0];e.target.value="";if(!file)return;
    run(async()=>{
      const layout=P.layoutBy(currentLayout()),result=await K.upload(file,"overlay",Math.max(layout.w,layout.h));
      frame.overlay=result.data;overlayImage=result.image;el("frameLayout").value=layout.id;drawFrame();
      message("PNG를 "+layout.name+"에 얹었어요. 미리보기를 확인해 주세요.");
    });
  };
  el("overlayClear").onclick=()=>{frame.overlay="";overlayImage=null;drawFrame();message("그림을 뺐어요. 프레임 저장을 누르면 적용돼요.");};
  el("frameForm").onsubmit=e=>{
    e.preventDefault();run(async()=>{
      readFrame();const next=K.profile();
      if(existing)next.frames=next.frames.map(f=>f.id===frame.id?frame:f);else next.frames.push(frame);
      await K.save(next);onChange({theme:frame.id,layout:frame.layout==="all"?getSetup().layout:frame.layout});
      dialog.close();notify("‘"+frame.name+"’ 프레임을 저장했어요.");
    });
  };
  el("frameDelete").onclick=()=>{el("deletePrompt").hidden=false;el("deleteConfirm").focus();};
  el("deleteCancel").onclick=()=>{el("deletePrompt").hidden=true;};
  el("deleteConfirm").onclick=()=>run(async()=>{
    const next=K.profile();next.frames=next.frames.filter(f=>f.id!==frame.id);await K.save(next);
    onChange({});dialog.close();notify("프레임을 삭제했어요.");
  });
};
