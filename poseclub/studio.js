"use strict";

(() => {
  const P=window.PrintStudio, $=id=>document.getElementById(id);
  if(["poseclub-school-booth.web.app","poseclub-school-booth.firebaseapp.com","thecozyforest.github.io"].includes(location.hostname))
    $("manualLink").href="https://thecozyforest.github.io/poseclub-guide/";
  const studentCode=new URLSearchParams(location.search).get("booth"), studentMode=studentCode!==null;
  // Every stage starts at the top, so a reload should too (it also keeps the rescue card in view).
  if("scrollRestoration" in history)history.scrollRestoration="manual";
  const icons={
    printer:'<path d="M7 8V3h10v5M7 17H4V9h16v8h-3M7 14h10v7H7z"/><path d="M16 11h1"/>',
    help:'<circle cx="12" cy="12" r="9"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.9 2.1c-1.1.7-1.5 1-1.5 2.3m0 3h.01"/>',
    focus:'<path d="M8 3H4a1 1 0 0 0-1 1v4m13-5h4a1 1 0 0 1 1 1v4M3 16v4a1 1 0 0 0 1 1h4m8 0h4a1 1 0 0 0 1-1v-4"/><circle cx="12" cy="12" r="3"/>',
    sliders:'<path d="M4 7h7m4 0h5M4 17h3m4 0h9"/><circle cx="13" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    camera:'<path d="M3 7h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="12.5" r="3.4"/>',
    images:'<rect x="6" y="4" width="15" height="14" rx="2"/><path d="m7 15 4-4 3 3 2-2 4 4M3 8v12h14"/><circle cx="16.5" cy="8" r=".9"/>',
    film:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4m-4 6h4m10-6h4m-4 6h4"/>',
    lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
    close:'<path d="m6 6 12 12M18 6 6 18"/>',
    aperture:'<circle cx="12" cy="12" r="9"/><path d="m14 3 4 7m3 3h-8m1 8-4-7m-6 2 4-7M6 5h8"/>',
    sparkles:'<path d="m13 3 2.2 5.8L21 11l-5.8 2.2L13 19l-2.2-5.8L5 11l5.8-2.2zM5 3v4M3 5h4m12 12v4m-2-2h4"/>',
    download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
    qr:'<path d="M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm12 0h2v3h4m-7 3h3m3 0h1"/>'
  };
  for(const item of document.querySelectorAll("[data-icon]")){
    item.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+icons[item.dataset.icon]+'</svg>';
  }
  const stages=["setup","capture","pick","edit"], titles=["네컷 사진관","사진 촬영","사진 고르기","나의 인화 사진"];
  const intros=["원하는 배치와 촬영 방식을 골라 보세요.","카메라를 보고 포즈를 준비하세요.","프레임에 담고 싶은 표정을 골라 보세요.","마음에 드는 색감과 손글씨를 더해요."];
  const shots=[], chosen=Array(4).fill(null), cropByShot=[];
  const state={stage:"setup",layout:"grid",theme:"milk",target:8,mode:"auto",timer:3,locked:false,mirror:true,date:new Date(),filter:"natural",light:0,warmth:0,portrait:0,caption:"",stickers:[],ink:[],selected:null,
    get photos(){return chosen.map(index=>shots[index]??null);},
    get crops(){return chosen.map(index=>cropByShot[index]);}
  };
  let examples=[],stream=null,mediaEpoch=0,actionEpoch=0,live=false,running=false,retakeIndex=null,editingFrame=false;
  let inspectedCut=0;
  let importBusy=false,saveBusy=false,pendingFrame=0,drag=null,shareInfo=null,toastTimeout=0,dialogEpoch=0,shotSerial=0;
  const filled=()=>chosen.filter(index=>index!==null).length;
  const say=message=>{$("announcer").textContent=message;};
  function toast(message){clearTimeout(toastTimeout);$("toast").textContent=message;$("toast").hidden=false;toastTimeout=setTimeout(()=>{$("toast").hidden=true;},3800);}
  const create=(tag,cls,txt)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el;};
  function button(label,cls,fn){const b=create("button",cls,label);b.type="button";b.addEventListener("click",fn);return b;}
  function radio(parent,group,id,label,cls,checked,fn){
    const wrap=create("label","choice "+cls),input=document.createElement("input");
    input.type="radio";input.name=group;input.value=id;input.checked=checked;input.setAttribute("aria-label",label);
    input.addEventListener("change",()=>{if(input.checked)fn(id);});wrap.append(input);parent.append(wrap);return wrap;
  }
  function segments(node,name,options,selected,fn){
    for(const [key,label] of options){const l=radio(node,name,key,label,"segment",String(selected)===key,fn);l.append(create("span","",label));}
  }
  const diagrams={
    "duo-v":[[10,1,12,8],[10,11,12,8]],
    "duo-h":[[1,5,14,10],[17,5,14,10]],
    vertical:[[11,1,10,3],[11,6,10,3],[11,11,10,3],[11,16,10,3]],
    horizontal:[[1,6,6,9],[9,6,6,9],[17,6,6,9],[25,6,6,9]],
    grid:[[4,1,11,8],[17,1,11,8],[4,11,11,8],[17,11,11,8]],
    focus:[[3,1,26,10],[3,13,7,6],[12.5,13,7,6],[22,13,7,6]]
  };
  for(const layout of P.layouts){
    const l=radio($("layoutOptions"),"layout",layout.id,layout.name,"layout-choice",layout.id===state.layout,id=>{setLayout(id);renderThemes();drawSetup();});
    l.insertAdjacentHTML("beforeend",'<svg viewBox="0 0 32 20" aria-hidden="true">'+diagrams[layout.id].map(r=>'<rect x="'+r[0]+'" y="'+r[1]+'" width="'+r[2]+'" height="'+r[3]+'" rx="1.1" fill="currentColor"/>').join("")+'</svg>');
    l.append(create("span","",layout.short));
  }
  function renderThemes(){
    const available=P.availableThemes(state.layout);
    if(!available.some(t=>t.id===state.theme))state.theme=available[0].id;
    $("themes").replaceChildren();
    for(const theme of available){
    const t=radio($("themes"),"theme",theme.id,theme.name,"theme-choice",theme.id===state.theme,id=>{state.theme=id;drawSetup();});
    const c=create("canvas");c.width=180;c.height=72;const g=c.getContext("2d");P.pattern(g,theme,180,72,9);
    if(theme.id==="milk"){g.strokeStyle="#e2dfd8";g.lineWidth=2;g.strokeRect(1,1,178,70);}
    if(theme.overlay)P.contain(g,SchoolKit.image(theme.overlay),{x:0,y:0,w:180,h:72});
    t.title=theme.name;t.append(c,create("span","",theme.name));
    const mark=create("span","selected-mark");mark.setAttribute("aria-hidden","true");mark.innerHTML='<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2"><path d="m2 6 2.6 2.5L10 3"/></svg>';t.append(mark);
    }
  }
  renderThemes();
  function setLayout(id){
    state.layout=id;
    const count=P.layoutBy(id).count??4;
    if(chosen.length>count)chosen.length=count;
    while(chosen.length<count)chosen.push(null);
    inspectedCut=Math.min(inspectedCut,count-1);
    state.target=Math.max(state.target,count,shots.length);
    syncSettings();
  }
  function syncSettings(){
    const min=Math.max(chosen.length,shots.length);
    const select=$("shotTarget");
    select.replaceChildren(...Array.from({length:9-min},(_,i)=>new Option((min+i)+"장",min+i)));
    select.value=String(state.target);
    select.disabled=state.locked||running||importBusy||retakeIndex!==null;
    for(const input of $("captureSettings").querySelectorAll("input")){
      input.checked=input.value===String(input.name==="timer"?state.timer:state.mode);
      input.disabled=state.locked||running||importBusy;
    }
    $("settingsSummary").textContent=(state.mode==="auto"?"자동":"직접")+" · "+state.target+"장 · "+(state.timer?state.timer+"초":"즉시");
    $("settingsTitle").textContent=state.locked?"촬영 설정 잠김":"촬영 설정";
    $("captureSettings").toggleAttribute("data-locked",state.locked);
    $("lockedSettingsHint").hidden=!state.locked;
  }
  segments($("modes"),"mode",[["auto","자동 연속"],["manual","직접 한 장씩"]],state.mode,k=>{if(!state.locked)state.mode=k;syncSettings();if(state.stage==="capture")refreshCameraUI();});
  segments($("timers"),"timer",[["0","즉시"],["1","1초"],["3","3초"],["5","5초"],["10","10초"]],state.timer,k=>{if(!state.locked)state.timer=Number(k);syncSettings();});
  $("shotTarget").onchange=e=>{
    if(state.locked){syncSettings();return;}
    state.target=Number(e.target.value);syncSettings();
    if(state.stage==="capture"){if(shots.length===state.target)finishShooting();else refreshCameraUI();}
  };
  syncSettings();
  segments($("filters"),"filter",Object.entries(P.filterNames),state.filter,k=>{
    state.filter=k;$("warmth").disabled=k==="mono";queueResult();
  });
  for(const type of P.stickerTypes){
    const b=button("","sticker-btn",()=>addSticker(type.id));b.setAttribute("aria-label",type.name+" 스티커 추가");b.title=type.name;
    const c=create("canvas");c.width=c.height=72;P.sticker(c.getContext("2d"),type.id,36,36,66);b.append(c);$("stickerTools").append(b);
  }
  function changeStage(stage){
    state.stage=stage;stages.forEach((s,i)=>{
      $(s).hidden=s!==stage;
      const li=document.querySelectorAll(".steps li")[i];
      if(s===stage)li.setAttribute("aria-current","step");else li.removeAttribute("aria-current");
      li.classList.toggle("done",i<stages.indexOf(stage));
    });
    const idx=stages.indexOf(stage),h=$("pageTitle");h.firstChild.nodeValue=titles[idx];$("pageIntro").textContent=intros[idx];
    $("schoolButton").hidden=stage==="capture"||stage==="pick";
    if(stage==="capture"&&retakeIndex!==null)h.firstChild.nodeValue="한 컷 다시 찍기";
    if(stage==="capture"||stage==="setup"){
      $(stage==="capture"?"captureSettingsMount":"setupSettings").append($("captureSettings"));
      $("captureSettings").open=stage==="capture";
      $("captureSettings").hidden=stage==="setup"&&editingFrame;
      syncSettings();
    }
    if(stage==="setup")drawSetup();
    if(stage==="pick")renderPicks();
    if(stage==="edit"){state.selected=null;queueResult();}
    if(stage==="capture")refreshCameraUI();
    window.scrollTo({top:0,behavior:"instant"});h.focus({preventScroll:true});
  }
  function showPreview(detail) {
    $("detailPreview").hidden=!detail;
    $("fullPreview").hidden=detail;
    $("showPrint").setAttribute("aria-pressed",String(!detail));
    $("showDetail").setAttribute("aria-pressed",String(detail));
  }
  $("showPrint").onclick=()=>showPreview(false);
  $("showDetail").onclick=()=>showPreview(true);
  const cutButtons=Array.from({length:4},(_,index)=>{
    const control=button("","cut-button",()=>inspectCut(index));
    control.setAttribute("aria-label",(index+1)+"번째 컷 확대");
    const thumbnail=create("canvas");thumbnail.setAttribute("aria-hidden","true");
    control.append(thumbnail,create("span","cut-number",String(index+1)));
    $("cutButtons").append(control);
    return control;
  });
  function copyCut(target,index,width){
    const layout=P.layoutBy(state.layout);
    const rect=P.slots(layout)[index],sheet=$("frontPrint");
    const scaleX=sheet.width/layout.w,scaleY=sheet.height/layout.h;
    target.width=width;target.height=Math.round(width*rect.h/rect.w);
    target.getContext("2d").drawImage(sheet,rect.x*scaleX,rect.y*scaleY,rect.w*scaleX,rect.h*scaleY,0,0,target.width,target.height);
  }
  function inspectCut(index){
    inspectedCut=index;
    copyCut($("cutDetail"),index,720);
    $("cutDetail").setAttribute("aria-label",(index+1)+"번째 컷 확대");
    $("proofCount").textContent=(index+1)+" / "+chosen.length;
    cutButtons.forEach((control,i)=>control.setAttribute("aria-pressed",String(i===index)));
  }
  function drawSetup(){
    $("editCustom").hidden=!P.themeBy(state.theme).layout;
    $("sampleBoard").dataset.layout=state.layout;$("previewTheme").textContent=P.themeBy(state.theme).name;$("previewLayout").textContent=P.layoutBy(state.layout).name;
    const shown=editingFrame?state.photos:examples;
    const ready=shown.length>=chosen.length;
    P.print($("frontPrint"),shown,{...state,crops:editingFrame?state.crops:[],stickers:editingFrame?state.stickers:[],ink:editingFrame?state.ink:[]},1600);
    $("frontPrint").setAttribute("aria-label",P.themeBy(state.theme).name+" · "+P.layoutBy(state.layout).name+" 완성 프레임");
    cutButtons.forEach((control,i)=>{
      control.hidden=i>=chosen.length;if(control.hidden)return;
      control.disabled=!ready;
      copyCut(control.querySelector("canvas"),i,160);
    });
    inspectCut(inspectedCut);
  }
  function closeDialog(){if($("dialog").open)$("dialog").close();}
  function showDialog(title,content){
    dialogEpoch++;$("dialogTitle").textContent=title;$("dialogBody").replaceChildren(content);
    if(!$("dialog").open)$("dialog").showModal();return dialogEpoch;
  }
  $("closeDialog").onclick=closeDialog;
  $("closeStudentBoard").onclick=()=>$("studentBoard").close();
  let printPolicy={mode:studentMode?"off":"device"},lastTicket=null;
  const deskOptions=new Map();
  function addDesk(desk){
    const info=PrintDesks.registration(desk);
    if(!deskOptions.has(info.key)){
      deskOptions.set(info.key,info);
      $("deskChoice").add(new Option(info.name,info.key));
    }
    return info;
  }
  async function refreshDesks(){
    if(studentMode||$("studentPrinting").value!=="desk")return;
    try{for(const desk of await PrintDesks.list())addDesk(desk);}catch{/* A connection file can also be used. */}
  }
  $("studentPrinting").onchange=()=>{$("deskSetup").hidden=$("studentPrinting").value!=="desk";refreshDesks();};
  window.addEventListener("focus",refreshDesks);
  $("deskImport").onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    try{
      if(file.size>8192)throw new Error();
      const info=addDesk(await PrintDesks.readRegistration(JSON.parse(await file.text())));
      $("deskChoice").value=info.key;
    }catch{toast("출력대에서 저장한 연결 파일을 골라 주세요.");}
    e.target.value="";
  };
  function policyLabel(policy){
    if(policy.mode==="desk")return policy.desk.name+" 출력대에서 인쇄";
    return policy.mode==="device"?"학생 기기에서 직접 인쇄":"학생 인쇄 꺼짐";
  }
  function applyPrinting(policy){
    printPolicy=policy;
    $("printPhoto").hidden=policy.mode!=="device";
    $("deskTicket").hidden=policy.mode!=="desk";
    $("studentPrintNote").hidden=policy.mode==="device";
    $("studentPrintNote").textContent=policy.mode==="desk"
      ?policy.desk.name+" 담당자에게 접수번호를 보여 주세요. 완성 사진을 암호화해 10분 동안 전달해요."
      :"이 부스에서는 인쇄를 쉬어요. 완성 사진은 저장할 수 있어요.";
    document.body.classList.toggle("print-restricted",policy.mode!=="device");
  }
  $("boothRetry").onclick=()=>location.reload();
  $("makeBoothLink").onclick=()=>makeShareLink(false);
  $("makeSchoolLink").onclick=()=>makeShareLink(true);
  async function makeShareLink(forDepartments){
    const control=$(forDepartments?"makeSchoolLink":"makeBoothLink");
    if(control.disabled||studentMode)return;
    const printing={mode:$("studentPrinting").value};
    if(!forDepartments&&printing.mode==="desk"){
      printing.desk=deskOptions.get($("deskChoice").value);
      if(!printing.desk){toast("이 링크를 맡을 출력대를 먼저 선택해 주세요.");$("deskChoice").focus();return;}
    }
    control.disabled=true;
    const content=create("div"),profile=SchoolKit.profile();
    const font=profile.fonts.find(f=>f.id===profile.brand.captionFont)?.name||CaptionFonts.choices[profile.brand.captionFont];
    const summary=create("p","",P.layoutBy(state.layout).name+" · "+P.themeBy(state.theme).name+" · "+font);
    const locked=forDepartments||$("lockStudentCapture").checked;
    const captureSummary=create("p","", $("settingsSummary").textContent+" · "+(locked?"촬영 설정 잠김":"학생이 촬영 설정 변경 가능"));
    const label=forDepartments?"부서 운영 링크":"학생용 촬영 링크";
    content.append(summary,create("p","",label+"를 만드는 중이에요."));
    const seq=showDialog(label,content);
    try{
      const capture={target:state.target,mode:state.mode,timer:state.timer};
      if(locked)capture.locked=true;
      const layout=state.layout,theme=state.theme;
      if(!forDepartments&&printing.mode==="desk")await PrintDesks.enabled(printing.desk);
      const result=forDepartments?await BoothLinks.publishSchool(profile,layout,theme,capture):await BoothLinks.publish(profile,layout,theme,capture,printing);
      if(seq!==dialogEpoch||!$("dialog").open)return;
      const field=create("input");field.type="text";field.id="boothLinkUrl";field.readOnly=true;field.value=result.url;field.setAttribute("aria-label",forDepartments?"부서 담당자에게 보낼 링크":"학생에게 보낼 링크");
      field.onclick=()=>field.select();
      const copy=button("링크 복사","btn primary",async()=>{
        try{await navigator.clipboard.writeText(result.url);copy.textContent="복사했어요";}
        catch{field.focus();field.select();toast("선택한 주소를 복사해 주세요.");}
      });
      const open=create("a","utility-btn",forDepartments?"부서 운영 화면 열기":"학생 화면 열기");open.href=result.url;open.target="_blank";open.rel="noopener noreferrer";
      const buttons=create("div","inline-controls");buttons.append(copy,open);
      const until=new Intl.DateTimeFormat("ko-KR",{month:"long",day:"numeric",hour:"numeric",minute:"2-digit"}).format(result.expires);
      const shareHint=forDepartments?"이 주소를 각 부서 담당자에게 보내세요. 담당자가 프린터를 연결한 노트북에서 열어 출력대를 등록하고 학생용 QR을 띄워요.":policyLabel(printing);
      content.replaceChildren(summary,captureSummary,create("p","",shareHint),field,buttons,create("p","tool-hint",until+"까지 사용할 수 있어요."));
      if(forDepartments)content.append(create("p","share-caution","담당자용 링크라 학생에게는 보내지 마세요. 학생은 각 부서 화면의 QR로 들어와요."));
      // Every new phone downloads the school frames and font once; large files use up the free quota quickly.
      if(result.bytes){
        const mb=result.bytes/1048576,size=mb<1?Math.max(1,Math.round(result.bytes/1024))+"KB":mb.toFixed(1)+"MB";
        const heavy=mb>=1.5;
        const note=create("p",heavy?"link-weight heavy":"link-weight","학생 한 명이 처음 열 때 약 "+size+"를 받아요. 한 번 연 기기는 다시 받지 않아요."+(heavy?" 학교 글꼴이나 그림 프레임이 커서 학생이 열 때 오래 걸리고 무료 사용량도 빨리 줄어요. 사진관 설정에서 WOFF2 글꼴이나 더 작은 PNG로 바꾸면 가벼워져요.":""));
        note.id="linkWeight";content.append(note);
      }
      if(!forDepartments&&typeof qrcode==="function"){
        const preview=create("img","student-qr-preview");
        preview.alt="학생용 촬영 링크 QR 코드";
        preview.src=studentQrImage(result.url);
        const enlarge=button("전자칠판에 QR 크게 띄우기","btn secondary",()=>{
          $("studentBoardQr").src=preview.src;
          $("studentBoardFrame").textContent=summary.textContent;
          $("studentBoardSettings").textContent=captureSummary.textContent+" · "+policyLabel(printing);
          $("studentBoard").showModal();
        });
        content.insertBefore(preview,field);
        buttons.prepend(enlarge);
      }
    }catch(e){if(seq===dialogEpoch&&$("dialog").open)content.replaceChildren(create("p","",e.message?.endsWith("요.")?e.message:"링크를 만들지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요."));}
    finally{control.disabled=false;}
  }
  $("dialog").addEventListener("click",e=>{if(e.target===$("dialog")){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog();}});
  $("dialog").addEventListener("close",()=>{dialogEpoch++;});
  $("helpButton").onclick=()=>{
    const list=create("ol","guide-list");
    const last=shareInfo?"사진을 기기에 저장하거나 QR로 휴대폰에서 받으세요.":"완성 사진을 PNG로 저장하세요. 교실 실행판에서는 휴대폰으로 받을 QR도 만들 수 있어요.";
    const captureHelp=state.locked?"선생님이 고른 "+$("settingsSummary").textContent+" 설정으로 찍어요.":"자동·직접 촬영, 찍을 장수와 카운트다운을 고르세요. 가지고 있는 사진도 불러올 수 있어요.";
    [["프레임",studentMode?"선생님이 고른 프레임을 확인하세요.":"두 컷이나 네 컷 배치와 프레임을 고르세요."],["촬영 설정",captureHelp],["사진 고르기","프레임의 칸 수만큼 찍으면 바로 꾸미기로 가요. 더 많이 찍으면 원하는 사진을 고를 수 있어요."],["꾸미고 저장하기","스티커를 붙이거나 손글씨를 써 보세요. "+last]].forEach(([a,b],i)=>{
      const li=create("li"),d=create("div");d.append(create("b","",a),create("p","",b));li.append(create("span","",String(i+1)),d);list.append(li);
    });
    const help=create("a","utility-btn","전체 사용설명서 열기");help.href=$("manualLink").href;help.target="_blank";help.rel="noopener";
    const content=create("div");content.append(list,help);showDialog(document.querySelector(".brand span").textContent+" 사용법",content);
  };
  function confirmDialog(title,message,yes,callback){
    const content=create("div");content.append(create("p","",message));const actions=create("div","dialog-actions");
    actions.append(button("취소","btn secondary",closeDialog),button(yes,"btn primary",()=>{closeDialog();callback();}));content.append(actions);showDialog(title,content);
  }

  function releaseCamera(camera){
    if(!camera)return;
    for(const track of camera.getTracks()){track.onended=null;track.stop();}
  }
  function stopMedia(){
    mediaEpoch++;actionEpoch++;live=false;running=false;$("countdown").textContent="";
    releaseCamera(stream);stream=null;
    $("cameraVideo").srcObject=null;
  }
  function overlay(title,detail,retry=false,showHelp=retry){
    $("cameraOverlay").hidden=false;$("viewGuides").hidden=true;$("cameraMessage").textContent=title;$("cameraHint").textContent=detail;
    $("retryCamera").hidden=!retry;
    $("cameraHelp").hidden=!showHelp;
  }
  function thumb(image){
    const c=create("canvas");c.width=240;c.height=160;P.cover(c.getContext("2d"),image,{x:0,y:0,w:240,h:160});return c;
  }
  function refreshCameraUI(){
    const retaking=retakeIndex!==null, complete=shots.length, current=retakeIndex??complete;
    $("viewfinder").classList.toggle("mirrored",state.mirror);$("mirror").checked=state.mirror;$("mirror").disabled=running;
    $("captureTitle").textContent=retakeIndex===null?"촬영 준비":String(retakeIndex+1)+"번째 컷 다시 찍기";
    $("frameCount").textContent=retaking?(current+1)+" / "+chosen.length:Math.min(complete+1,state.target)+" / "+state.target;$("shoot").disabled=!live||importBusy;
    $("shoot").querySelector("span").textContent=running?"촬영 멈추기":retaking?"이 컷 다시 찍기":state.mode==="manual"?"한 장 찍기":complete?"이어서 촬영":"촬영 시작";
    $("importCapture").disabled=running||importBusy;$("backSetup").disabled=running||importBusy;
    $("importCapture").querySelector("span").textContent=retakeIndex===null?"사진 불러오기":"사진으로 교체";
    $("backSetup").textContent=retaking?"꾸미기로 돌아가기":studentMode?"촬영 준비로":"프레임 다시 고르기";
    $("chooseCaptured").hidden=retaking||complete<minimumForPicking()||running||importBusy;
    syncSettings();
    $("captureSelection").textContent=P.themeBy(state.theme).name+" · "+P.layoutBy(state.layout).name;
    const after=state.target===chosen.length?"찍은 순서대로 바로 꾸며요.":state.target+"장 중 "+chosen.length+"장을 골라요.";
    $("captureCopy").textContent=retaking?"새 사진을 찍으면 이 컷만 바뀌어요.":(state.mode==="manual"?"버튼을 누를 때마다 한 장씩 찍어요. ":"한 번 누르면 남은 컷을 연속으로 찍어요. ")+after;
    const row=$("shotRow");row.replaceChildren();
    const strip=retaking?state.photos:Array.from({length:state.target},(_,i)=>shots[i]);
    strip.forEach((photo,i)=>{const el=create("div","shot"+(photo?" has-photo":"")+(i===current?" current":""));el.setAttribute("aria-label",(i+1)+"번째 컷 "+(photo?"완료":"대기"));el.append(photo?thumb(photo):document.createTextNode((i+1)+"컷"));row.append(el);});
  }
  async function openMedia(){
    stopMedia();const epoch=mediaEpoch;
    if(state.stage!=="capture")changeStage("capture");
    overlay("카메라를 여는 중이에요","브라우저가 물으면 카메라 사용을 허용해 주세요.",false,true);refreshCameraUI();
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw new Error(window.isSecureContext?"unsupported-camera":"insecure");
      const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:"user"},width:{ideal:1600},height:{ideal:1080}}});
      if(epoch!==mediaEpoch||state.stage!=="capture"){releaseCamera(s);return;}
      stream=s;const video=$("cameraVideo");video.srcObject=s;await video.play();
      if(epoch!==mediaEpoch)return;
      live=video.videoWidth>0;
      if(!live)throw new Error("no-frame");
      s.getVideoTracks()[0].onended=()=>{if(stream===s){stopMedia();overlay("카메라 연결이 끊겼어요","카메라를 다시 연결하거나 남은 사진을 불러오세요.",true);refreshCameraUI();}};
      $("cameraOverlay").hidden=true;$("viewGuides").hidden=false;refreshCameraUI();
    }catch(e){
      if(epoch!==mediaEpoch)return;
      stopMedia();
      if(e.name==="NotAllowedError"||e.name==="SecurityError"){
        overlay("카메라 사용 권한이 필요해요","이 사이트와 브라우저의 카메라 권한을 확인해 주세요.",true);
      }else if(e.name==="NotFoundError"){
        overlay("연결된 카메라가 없어요","웹캠이 사진관을 연 기기에 연결되어 있는지 확인해 주세요.",true);
      }else if(e.message==="insecure"||e.message==="unsupported-camera"){
        overlay("이 화면에서 카메라를 쓸 수 없어요","사진관 주소 전체를 복사해 Safari·Chrome·Edge에서 HTTPS로 열어 주세요.",true);
      }else{
        overlay("카메라 영상을 열 수 없어요","카메라를 쓰는 다른 앱을 닫고 렌즈 가림막과 웹캠 연결을 확인해 주세요.",true);
      }
      refreshCameraUI();
    }
  }
  function enterEdit(){stopMedia();retakeIndex=null;editingFrame=false;changeStage("edit");}
  function minimumForPicking(){return state.locked?state.target:chosen.length;}
  const picker=startCutPicker({state,shots,chosen,cropByShot,thumb,showDialog,closeDialog});
  function renderPicks(){picker.open();$("confirmPicks").textContent="이 "+chosen.length+"컷으로 꾸미기";$("moreShots").hidden=shots.length>=state.target;}
  function fillInOrder(){for(let i=0;i<chosen.length;i++)chosen[i]=i;}
  function finishShooting(){
    if(shots.length===state.target&&state.target===chosen.length){fillInOrder();enterEdit();}
    else enterPick();
  }
  function enterPick(){
    if(shots.length<minimumForPicking())return;
    stopMedia();retakeIndex=null;
    if(shots.length===chosen.length&&!filled())fillInOrder();
    changeStage("pick");
  }
  $("confirmPicks").onclick=()=>{if(filled()===chosen.length)enterEdit();};
  $("repick").onclick=$("chooseCaptured").onclick=enterPick;
  $("moreShots").onclick=()=>{openMedia();};
  function usePhoto(photo){
    if(!shots.length)state.date=new Date();
    const index=retakeIndex===null?shots.length:chosen[retakeIndex];
    shots[index]=photo;cropByShot[index]=undefined;shotSerial++;say((index+1)+"번째 사진을 담았어요.");
  }
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function takeSequence(){
    if(running){running=false;actionEpoch++;$("countdown").textContent="";refreshCameraUI();return;}
    if(!live)return;
    running=true;const epoch=++actionEpoch;
    const amount=state.mode==="manual"?1:state.target-shots.length;
    const targets=retakeIndex===null?Array.from({length:amount},(_,i)=>shots.length+i):[retakeIndex];
    refreshCameraUI();
    try{
      for(const index of targets){
        for(let count=state.timer;count>0;count--){
          if(epoch!==actionEpoch)return;
          $("countdown").textContent=String(count);say((index+1)+"번째 컷, "+count+"초");await delay(1000);
        }
        if(epoch!==actionEpoch||!live)return;
        $("countdown").textContent="";const v=$("cameraVideo");if(!v.videoWidth||v.readyState<2)throw new Error("frame");
        const c=create("canvas"),scale=Math.min(1,1600/Math.max(v.videoHeight,v.videoWidth));
        c.width=Math.round(v.videoWidth*scale);c.height=Math.round(v.videoHeight*scale);const g=c.getContext("2d");
        if(state.mirror){g.translate(c.width,0);g.scale(-1,1);}g.drawImage(v,0,0,c.width,c.height);
        usePhoto(c);
        if(!window.matchMedia("(prefers-reduced-motion: reduce)").matches){
          $("shutterLight").animate?.([{opacity:0.66},{opacity:0}],{duration:210,easing:"ease-out"});
        }
        if(retakeIndex!==null){enterEdit();return;}
        if(shots.length===state.target){finishShooting();return;}
        refreshCameraUI();
        if(state.mode==="auto")await delay(state.timer?250:1000);
      }
    }catch{if(epoch===actionEpoch){stopMedia();overlay("카메라 영상을 읽지 못했어요","이미 찍은 컷은 남아 있어요. 카메라를 다시 열어 주세요.",true);}}
    finally{if(epoch===actionEpoch){running=false;refreshCameraUI();}}
  }
  function frameMode(on){
    editingFrame=on;
    $("openCamera").lastChild.nodeValue=on?"선택한 구성 적용":"카메라 열기";
    $("importSetup").hidden=on;
    document.querySelector(".example-label").textContent=on?"내 사진":"예시 사진";
  }
  $("openCamera").onclick=()=>{
    if(editingFrame){
      frameMode(false);
      if(filled()===chosen.length){enterEdit();return;}
      if(shots.length>=chosen.length){enterPick();return;}
    }
    if(shots.length===state.target){finishShooting();return;}
    retakeIndex=null;openMedia();
  };
  $("shoot").onclick=takeSequence;$("retryCamera").onclick=openMedia;$("mirror").onchange=e=>{state.mirror=e.target.checked;refreshCameraUI();};
  $("backSetup").onclick=()=>{if(retakeIndex!==null)enterEdit();else{stopMedia();frameMode(false);changeStage("setup");}};
  $("editFrame").onclick=()=>{frameMode(true);changeStage("setup");};
  function chooseFiles(){$("pickFiles").multiple=retakeIndex===null;$("pickFiles").value="";$("pickFiles").click();}
  $("importSetup").onclick=chooseFiles;$("importCapture").onclick=chooseFiles;
  async function readPhoto(file){
    const url=URL.createObjectURL(file);
    try{
      const img=new Image();img.src=url;await img.decode();
      const scale=Math.min(1,1700/Math.max(img.naturalWidth,img.naturalHeight)),c=create("canvas");
      c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));
      const g=c.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);return c;
    }finally{URL.revokeObjectURL(url);}
  }
  $("pickFiles").onchange=async e=>{
    const files=Array.from(e.target.files||[]);if(!files.length||importBusy||running)return;
    importBusy=true;stopMedia();if(state.stage!=="capture")changeStage("capture");
    overlay("사진을 불러오는 중이에요","");refreshCameraUI();let ignored=0,broken=0,added=0;
    try{
      for(const file of files){
        if(retakeIndex===null&&shots.length>=state.target){ignored++;continue;}
        try{usePhoto(await readPhoto(file));added++;if(retakeIndex!==null)break;}catch{broken++;}
      }
    }finally{importBusy=false;$("pickFiles").value="";}
    if(retakeIndex!==null&&added)enterEdit();
    else if(retakeIndex===null&&shots.length>=minimumForPicking())finishShooting();
    else{overlay(retakeIndex===null?"다음 컷을 채워 주세요":"이 컷을 다시 찍어 주세요",retakeIndex===null?"현재 "+shots.length+" / "+state.target+"장. 사진을 더 불러오거나 카메라로 이어 찍으세요.":"사진을 다시 고르거나 카메라를 열어 주세요.",true,false);refreshCameraUI();}
    if(broken)toast("열 수 없는 사진이 있어요. JPG나 PNG 파일로 다시 골라 주세요.");
    else if(ignored)toast("촬영 설정에 맞춰 "+state.target+"장까지 담았어요.");
  };

  const ink=BoothInk.attach(state.ink,queueResult);
  function tabTools(tab){
    ink.finish();
    for(const name of ["decorate","ink","adjust"]){
      $(name+"Tools").hidden=name!==tab;
      $(name+"Tab").setAttribute("aria-pressed",String(name===tab));
    }
    $("inkSurface").hidden=tab!=="ink";
    if(tab!=="decorate"){state.selected=null;ring();}
  }
  for(const name of ["decorate","ink","adjust"])$(name+"Tab").onclick=()=>tabTools(name);
  $("caption").oninput=e=>{state.caption=e.target.value;queueResult();};
  const toneControls=["light","warmth","portrait"];
  for(const name of toneControls)$(name).oninput=e=>{state[name]=Number(e.target.value);$(name+"Val").value=(state[name]>0?"+":"")+state[name];queueResult();};
  function resetTone(){
    state.filter="natural";$("warmth").disabled=false;
    for(const name of toneControls){state[name]=0;$(name).value=0;$(name+"Val").value=0;}
    $("filters").querySelector('input[value="natural"]').checked=true;queueResult();
  }
  $("resetAdjust").onclick=resetTone;
  function renderResult(){
    if(state.stage!=="edit"||filled()!==chosen.length)return;
    const board=$("resultBoard"),layout=P.layoutBy(state.layout),ratio=Math.min((board.clientWidth-42)/layout.w,(board.clientHeight-76)/layout.h);
    if(ratio<=0)return;
    const paper=$("resultPaper");paper.style.width=Math.round(ratio*layout.w)+"px";paper.style.height=Math.round(ratio*layout.h)+"px";
    P.print($("resultCanvas"),state.photos,state,Math.ceil(Math.max(layout.w,layout.h)*ratio*Math.min(2.5,window.devicePixelRatio||1)));
    $("resultTheme").textContent=P.themeBy(state.theme).name+" · "+layout.name;ring();
    queueRescue();syncSaveState();
  }
  function queueResult(){if(pendingFrame)return;pendingFrame=requestAnimationFrame(()=>{pendingFrame=0;renderResult();});}
  if(typeof ResizeObserver!=="undefined")new ResizeObserver(queueResult).observe($("resultBoard"));
  window.addEventListener("resize",queueResult);
  function activeSticker(){return state.stickers.find(s=>s.id===state.selected);}
  function ring(){
    const s=activeSticker(),r=$("stickerRing"),c=$("resultCanvas");r.hidden=!s;$("removeSticker").disabled=!s;
    $("stickerSettings").hidden=!s;
    if(!s)return;const d=s.size*Math.min(c.clientWidth,c.clientHeight);
    $("stickerColor").value=s.color??P.stickerColors[s.type];$("stickerSize").value=Math.round(s.size*100);$("stickerAngle").value=Math.round(s.angle*180/Math.PI);
    Object.assign(r.style,{left:(s.x*100)+"%",top:(s.y*100)+"%",width:d+"px",height:d+"px"});
  }
  function addSticker(type){
    if(state.stickers.length>=30){toast("스티커는 한 장에 30개까지 붙일 수 있어요.");return;}
    const id=++shotSerial, s={id,type,x:.47+(id%3)*.035,y:.43+(id%4)*.04,size:.21,angle:0};
    state.stickers.push(s);state.selected=id;queueResult();say("스티커를 붙였어요.");
  }
  function deleteSticker(){if(state.selected===null)return;state.stickers=state.stickers.filter(s=>s.id!==state.selected);state.selected=null;queueResult();}
  $("removeSticker").onclick=deleteSticker;
  for(const id of ["stickerColor","stickerSize","stickerAngle"])$(id).oninput=()=>{
    const s=activeSticker();if(!s)return;
    s.color=$("stickerColor").value;s.size=Number($("stickerSize").value)/100;s.angle=Number($("stickerAngle").value)*Math.PI/180;
    moveSticker(s,s.x,s.y);
  };
  function point(e){const r=$("resultCanvas").getBoundingClientRect();return{x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height,w:r.width,h:r.height};}
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  function moveSticker(s,x,y){
    const l=P.layoutBy(state.layout),radius=s.size*Math.min(l.w,l.h)*.46;
    s.x=clamp(x,radius/l.w,1-radius/l.w);s.y=clamp(y,radius/l.h,1-radius/l.h);queueResult();
  }
  $("resultCanvas").onpointerdown=e=>{
    const p=point(e),found=state.stickers.slice().reverse().find(s=>Math.hypot((s.x-p.x)*p.w,(s.y-p.y)*p.h)<Math.max(13,s.size*Math.min(p.w,p.h)*.64));
    state.selected=found?.id??null;ring();
    if(found){drag={id:e.pointerId,dx:found.x-p.x,dy:found.y-p.y};e.currentTarget.setPointerCapture(e.pointerId);}
  };
  $("resultCanvas").onpointermove=e=>{if(drag?.id!==e.pointerId)return;const p=point(e),s=activeSticker();if(s)moveSticker(s,p.x+drag.dx,p.y+drag.dy);};
  $("resultCanvas").onlostpointercapture=()=>{drag=null;};$("resultCanvas").onpointercancel=()=>{drag=null;};
  $("resultCanvas").onkeydown=e=>{
    const s=activeSticker();if(!s)return;
    if(["Backspace","Delete"].includes(e.key)){e.preventDefault();deleteSticker();return;}
    const deltas={ArrowLeft:[-.01,0],ArrowRight:[.01,0],ArrowUp:[0,-.01],ArrowDown:[0,.01]},d=deltas[e.key];
    if(d){e.preventDefault();moveSticker(s,s.x+d[0],s.y+d[1]);}
  };
  $("retake").onclick=()=>{
    const box=create("div","retake-grid");state.photos.forEach((photo,i)=>{
      const b=button("","",()=>{closeDialog();retakeIndex=i;openMedia();});b.append(thumb(photo),create("span","",(i+1)+"번째 컷"));box.append(b);
    });showDialog("어느 컷을 다시 찍을까요?",box);
  };
  $("startOver").onclick=()=>confirmDialog("새로 촬영할까요?","새로 시작하면 지금 찍은 사진과 꾸미기가 지워져요. 간직할 사진은 먼저 저장해 주세요.","새로 시작",()=>{
    stopMedia();shots.length=0;chosen.fill(null);cropByShot.length=0;state.stickers=[];state.selected=null;state.caption="";$("caption").value="";state.date=new Date();retakeIndex=null;inspectedCut=0;
    $("candidates").replaceChildren();$("pickSlots").replaceChildren();$("shotRow").replaceChildren();
    for(const id of ["pickCanvas","resultCanvas","printSheet"]){const canvas=$(id);canvas.width=canvas.width;}
    document.body.classList.remove("printing-photo");
    lastTicket=null;keptBy="";keptSignature="";clearTimeout(rescueTimer);rescueTimer=0;rescueSeq++;Rescue.clear().catch(()=>{});
    ink.reset();tabTools("decorate");resetTone();frameMode(false);changeStage("setup");
  });
  async function drawFinalPhoto(canvas){
    ink.finish();if(filled()!==chosen.length)throw new Error("incomplete");
    await schoolReady;
    await document.fonts.ready;
    P.print(canvas,state.photos,state,3000);
  }
  async function exportBlob(type="image/png",quality){
    const c=create("canvas");await drawFinalPhoto(c);
    const blob=await new Promise(resolve=>c.toBlob(resolve,type,quality));if(!blob)throw new Error("encode");return blob;
  }
  // What leaves the device (QR, print desk) is a high-quality JPEG, about a quarter of the PNG,
  // so a free Firebase plan lasts much longer. "사진 저장" still gives the lossless PNG.
  const exportTransfer=()=>exportBlob("image/jpeg",0.95);
  function saveLink(blob){
    const brandName=document.querySelector(".brand span").textContent;
    const prefix=brandName==="Pose Club"?"포즈클럽":brandName.replace(/[<>:"/\\|?*\u0000-\u001f]/g,"").trim()||"pose-club";
    const a=create("a");a.download=prefix+"_"+P.dateText(state.date).replaceAll(".","")+"_"+new Date().toTimeString().slice(0,8).replaceAll(":","")+".png";
    const url=URL.createObjectURL(blob);a.href=url;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),90000);
  }
  function busySave(flag){saveBusy=flag;$("download").disabled=flag;$("makeQr").disabled=flag;$("printPhoto").disabled=flag;$("deskTicket").disabled=flag;}
  // A crowded moment shows a calm waiting note; closing the window stops the wait.
  function queued(content,seq){
    return {
      active:()=>seq===dialogEpoch&&$("dialog").open,
      update:seconds=>{
        if(seq!==dialogEpoch)return;
        const note=create("p","queue-note","사진을 보내려는 사람이 많아 순서를 기다리고 있어요. 자리가 나면 바로 보낼게요."+(seconds>0&&seconds<=120?" (약 "+seconds+"초)":""));
        note.id="queueNote";
        content.replaceChildren(note,create("p","tool-hint","이 창을 닫으면 기다리기를 멈춰요."));
      }
    };
  }
  $("deskTicket").onclick=async()=>{
    if(saveBusy||printPolicy.mode!=="desk")return;
    busySave(true);
    const content=create("div");
    content.append(create("p","","출력용 사진을 준비하고 있어요."));
    const seq=showDialog(printPolicy.desk.name+" 인쇄 접수",content);
    try{
      if(!await PrintDesks.enabled(printPolicy.desk))throw new Error(printPolicy.desk.name+" 출력이 잠시 중지됐어요. 담당자가 다시 열면 같은 링크에서 접수할 수 있어요.");
      const blob=await exportTransfer();
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await blob.arrayBuffer()))).join("-");
      if(lastTicket?.digest!==digest||lastTicket.expiresAt<=Date.now())
        lastTicket={...await PhotoPickup.issueTicket(blob,printPolicy.desk,queued(content,seq)),digest};
      if(seq!==dialogEpoch||!$("dialog").open)return;
      const until=new Date(lastTicket.expiresAt).toLocaleTimeString("ko-KR",{hour:"numeric",minute:"2-digit"});
      const number=create("strong","desk-ticket-number",lastTicket.ticket);number.id="issuedTicket";
      content.replaceChildren(number,create("p","",printPolicy.desk.name+" 담당자에게 "+until+"까지 이 번호를 보여 주세요. 담당자가 확인한 뒤 인쇄해요."),
        create("p","tool-hint","10분이 지나면 같은 버튼을 다시 눌러 새 번호를 받으세요. 인쇄를 받을 때까지 이 화면을 닫지 마세요."));
    }catch(e){if(seq===dialogEpoch)content.replaceChildren(create("p","",e.message?.endsWith("요.")?e.message:"접수번호를 만들지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요."));}
    finally{busySave(false);}
  };
  $("printPhoto").onclick=async()=>{
    if(saveBusy||printPolicy.mode!=="device")return;
    busySave(true);
    try{
      await drawFinalPhoto($("printSheet"));
      document.body.classList.add("printing-photo");
      window.print();
    }catch{
      document.body.classList.remove("printing-photo");
      toast("인쇄 창을 열지 못했어요. 사진을 저장한 뒤 기기의 인쇄 메뉴를 이용해 주세요.");
    }finally{busySave(false);}
  };
  window.addEventListener("beforeprint",()=>{
    if(printPolicy.mode==="device"&&state.stage==="edit"&&filled()===chosen.length){
      ink.finish();P.print($("printSheet"),state.photos,state,3000);
      document.body.classList.add("printing-photo");
    }
  });
  window.addEventListener("afterprint",()=>document.body.classList.remove("printing-photo"));
  $("download").onclick=async()=>{
    if(saveBusy)return;busySave(true);
    try{const blob=await exportBlob();saveLink(blob);keptSignature=editSignature();keptBy="download";syncSaveState();toast("PNG 사진을 저장했어요.");}catch{toast("사진을 저장하지 못했어요. 다시 시도해 주세요.");}finally{busySave(false);}
  };
  // Warn before leaving with photos that were neither saved nor sent to a phone by QR.
  let keptSignature="",keptBy="";
  // The line under the save button always says whether this version is kept.
  function syncSaveState(){
    const kept=keptBy&&editSignature()===keptSignature,note=$("saveState");
    note.classList.toggle("done",!!kept);
    note.textContent=!kept?"아직 이 기기에 저장하지 않았어요.":keptBy==="download"?"저장했어요. 꾸미기를 바꾸면 다시 저장해 주세요.":"QR을 만들었어요. 휴대폰에 저장됐는지 확인해 주세요.";
  }
  function editSignature(){
    return JSON.stringify([shots.length,shotSerial,chosen,state.crops,state.layout,state.theme,state.filter,state.light,state.warmth,state.portrait,state.caption,state.stickers,state.ink.map(s=>s.color+s.width+":"+s.points.length)]);
  }
  window.addEventListener("beforeunload",e=>{
    if(!shots.length||editSignature()===keptSignature)return;
    e.preventDefault();e.returnValue="";
  });
  // Keep the latest finished photo for this tab only, for ten minutes, inside this browser.
  // It covers a reload or a phone browser that drops the tab; it is never uploaded.
  const Rescue=(()=>{
    const ttl=600000;let tab=null,opening=null;
    try{tab=sessionStorage.getItem("poseclub-rescue-tab");if(!tab){tab=Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>b.toString(16).padStart(2,"0")).join("");sessionStorage.setItem("poseclub-rescue-tab",tab);}}catch{tab=null;}
    function db(){
      if(!opening)opening=new Promise((resolve,reject)=>{
        const request=indexedDB.open("poseclub-rescue",1);
        request.onupgradeneeded=()=>request.result.createObjectStore("photos",{keyPath:"tab"});
        request.onsuccess=()=>resolve(request.result);request.onerror=()=>{opening=null;reject(request.error);};
      });
      return opening;
    }
    // Resolve when the transaction has committed, so a reload right after cannot undo it.
    async function run(mode,action){
      const tx=(await db()).transaction("photos",mode),request=action(tx.objectStore("photos"));
      return new Promise((resolve,reject)=>{tx.oncomplete=()=>resolve(request.result);tx.onabort=tx.onerror=()=>reject(tx.error||request.error);});
    }
    async function purge(){
      const rows=await run("readonly",s=>s.getAll());
      for(const row of rows)if(row.until<=Date.now())await run("readwrite",s=>s.delete(row.tab));
    }
    return {
      ready:!!tab&&typeof indexedDB!=="undefined",
      keep:blob=>run("readwrite",s=>s.put({tab,blob,until:Date.now()+ttl})),
      async take(){await purge();const row=await run("readonly",s=>s.get(tab));return row&&row.until>Date.now()?row:null;},
      clear:()=>run("readwrite",s=>s.delete(tab))
    };
  })();
  let rescueTimer=0,rescueSeq=0,rescueUrl="";
  function queueRescue(){
    if(!Rescue.ready||state.stage!=="edit")return;
    clearTimeout(rescueTimer);rescueTimer=setTimeout(saveRescue,1800);
  }
  async function saveRescue(){
    rescueTimer=0;
    if(state.stage!=="edit"||filled()!==chosen.length)return;
    const seq=++rescueSeq,signature=editSignature();
    try{
      // A stroke still being drawn is left out rather than cut short; the next pause stores it.
      const c=create("canvas");await schoolReady;await document.fonts.ready;P.print(c,state.photos,state,3000);
      const blob=await new Promise(resolve=>c.toBlob(resolve,"image/png"));
      if(blob&&seq===rescueSeq&&signature===editSignature())await Rescue.keep(blob);
    }catch{/* Saving and QR still work without the backup. */}
  }
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&rescueTimer){clearTimeout(rescueTimer);saveRescue();}});
  function hideRescue(){$("rescuePanel").hidden=true;$("rescuePhoto").removeAttribute("src");if(rescueUrl)URL.revokeObjectURL(rescueUrl);rescueUrl="";}
  async function showRescue(){
    if(!Rescue.ready)return;
    let row;try{row=await Rescue.take();}catch{return;}
    if(!row||shots.length)return;
    rescueUrl=URL.createObjectURL(row.blob);$("rescuePhoto").src=rescueUrl;
    $("rescueUntil").textContent=new Date(row.until).toLocaleTimeString("ko-KR",{hour:"numeric",minute:"2-digit"});
    $("rescuePanel").hidden=false;
    // A reload restores the old scroll position once images finish; bring the card into view so it is not missed.
    const toTop=()=>{if(state.stage==="setup"&&!$("rescuePanel").hidden)window.scrollTo({top:0,behavior:"instant"});};
    requestAnimationFrame(toTop);
    if(document.readyState!=="complete")window.addEventListener("load",()=>requestAnimationFrame(toTop),{once:true});
    setTimeout(hideRescue,Math.max(0,row.until-Date.now()));
    $("rescueSave").onclick=()=>{saveLink(row.blob);toast("PNG 사진을 저장했어요.");$("rescueHint").textContent="저장했어요. 사진첩에서 확인한 뒤 지우기를 눌러 주세요.";};
    // Hide the card only once the copy is really gone, so an immediate reload cannot bring it back.
    $("rescueDrop").onclick=async()=>{$("rescueDrop").disabled=true;try{await Rescue.clear();}catch{/* It expires on its own. */}hideRescue();$("rescueDrop").disabled=false;};
  }
  async function loadShareInfo(){
    if(!["https:","http:"].includes(location.protocol))return;
    // A plain static deployment provides the complete device-local booth.
    // The classroom server advertises its short-lived transfer endpoint here.
    try{
      // Firebase Hosting maps /api/booth-info to booth-info.json; plain static hosts such as GitHub Pages
      // serve the file itself. The classroom server answers /api/booth-info with its own LAN endpoint.
      let res=await fetch("./api/booth-info",{cache:"no-store",headers:{Accept:"application/json"}});
      if(!res.ok||!res.headers.get("Content-Type")?.includes("application/json"))res=await fetch("./booth-info.json",{cache:"no-store",headers:{Accept:"application/json"}});
      if(!res.ok||!res.headers.get("Content-Type")?.includes("application/json"))return;
      const info=await res.json();if(info.share==="lan"||info.share==="web"||(info.share==="pickup"&&window.crypto?.subtle)){shareInfo=info;$("makeQr").hidden=false;
        if(info.share==="pickup"){
          if(!studentMode)$("shareSetup").hidden=false;
          PhotoPickup.tidy().catch(()=>{});
        }
        $("privacyNote").textContent=info.share==="pickup"?"QR을 누르면 완성 사진을 암호화해 10분간 공유해요.":"사진은 이 기기에서 편집하고, QR을 만들 때만 잠시 공유해요.";}
    }catch{/* A local download remains available offline. */}
  }
  $("makeQr").onclick=async()=>{
    if(saveBusy||!shareInfo)return;busySave(true);
    const content=create("div");content.append(create("p","","완성 사진으로 QR을 만드는 중이에요."));const seq=showDialog("휴대폰으로 사진 받기",content);
    try{
      // Only the Firebase pickup is metered, so only it gets the lighter JPEG; the classroom server keeps PNG.
      const photo=shareInfo.share==="pickup"?await exportTransfer():await exportBlob(),signature=editSignature();
      let data;
      if(shareInfo.share==="pickup")data=await PhotoPickup.publish(photo,queued(content,seq));
      else {
        const res=await fetch("./api/shares",{method:"POST",headers:{"Content-Type":"image/png"},body:photo});
        if(!res.ok)throw new Error(String(res.status));
        data=await res.json();
      }
      keptSignature=signature;keptBy="qr";syncSaveState();
      if(dialogEpoch!==seq||!$("dialog").open)return;
      const receiveUrl=new URL(data.url,location.href).href;
      const q=qrcode(0,"M");q.addData(receiveUrl);q.make();const img=create("img","qr-image");img.alt="완성 사진을 받는 QR 코드";img.src=q.createDataURL(6,24);
      const note=shareInfo.share==="lan"?"휴대폰을 이 PC와 같은 와이파이에 연결한 뒤 기본 카메라로 QR을 찍어 주세요.":"휴대폰 카메라로 QR을 찍어 주세요. 이 코드를 가진 사람은 10분 동안 사진을 받을 수 있어요.";
      const expiry=new Date(data.expiresAt).toLocaleTimeString("ko-KR",{hour:"2-digit",minute:"2-digit"});
      content.replaceChildren(img,create("p","",note),create("p","","이 사진만 열리는 링크예요. "+expiry+"까지 받을 수 있어요."));
      const a=create("a","inline-button","사진 받는 페이지 열기");a.href=receiveUrl;a.target="_blank";a.rel="noreferrer";content.append(a);
    }catch(error){if(dialogEpoch===seq)content.replaceChildren(create("p","",error.message?.endsWith("요.")?error.message:"QR을 만들지 못했어요. 촬영한 기기에는 사진을 저장할 수 있어요."),button("기기에 저장","btn primary",()=>{closeDialog();$("download").click();}));}
    finally{busySave(false);}
  };
  document.addEventListener("visibilitychange",()=>{
    if(!document.hidden||state.stage!=="capture"||(!live&&!running&&!stream))return;
    stopMedia();overlay("촬영을 잠시 멈췄어요","찍은 컷은 그대로 있어요. 카메라를 열고 이어 찍으세요.",true);refreshCameraUI();
  });
  window.addEventListener("pagehide",stopMedia);
  function applySchool(change={}){
    const profile=SchoolKit.profile();
    P.configure(profile);SchoolKit.applyBrand(profile.brand);titles[0]=profile.brand.title;
    document.title=profile.brand.name+" · "+profile.brand.title;
    if(state.stage==="setup")$("pageTitle").firstChild.nodeValue=profile.brand.title;
    $("printHint").textContent="비워 두면 "+profile.brand.printName+"이 들어가요.";
    if(change.capture)Object.assign(state,change.capture);
    if(change.printing)applyPrinting(change.printing);
    if(change.layout)setLayout(change.layout);
    if(change.theme)state.theme=change.theme;
    $("layoutOptions").querySelector('input[value="'+state.layout+'"]').checked=true;
    renderThemes();drawSetup();queueResult();
  }
  async function loadSchool(){
    if(studentMode){
      // The booth must keep running at an event: a slow or failed school link offers the basic frame
      // instead of a dead end, and saving never waits on a link that will not answer.
      let chooseBasic;
      const basic=new Promise(resolve=>{chooseBasic=resolve;});
      $("boothBasic").onclick=()=>chooseBasic();
      const slow=setTimeout(()=>{
        $("boothStatusHint").textContent="학교 프레임을 받는 데 시간이 걸리고 있어요. 조금 더 기다리거나 다시 열기를 눌러 주세요.";
        $("boothRetry").hidden=false;
      },12000);
      const later=setTimeout(()=>{$("boothBasic").hidden=false;},30000);
      const offline=e=>!e?.message?.endsWith("요.")||e.message.includes("인터넷");
      const opening=(async()=>{
        for(let attempt=0;;attempt++){
          try{return await BoothLinks.open(studentCode);}
          catch(e){if(attempt>=2||!offline(e))throw e;await new Promise(r=>setTimeout(r,attempt?3000:1000));}
        }
      })();
      const result=await Promise.race([opening.then(settings=>({settings}),error=>({error})),basic.then(()=>({basic:true}))]);
      clearTimeout(slow);clearTimeout(later);
      if(result.settings){
        applySchool(result.settings);
        intros[0]="선생님이 고른 프레임이에요. 촬영 설정을 확인하고 카메라를 열어 보세요.";
        $("pageIntro").textContent=intros[0];$("chooseTitle").textContent="촬영 시작";
        $("backSetup").textContent="촬영 준비로";document.querySelector(".steps li").lastChild.nodeValue="촬영 준비";
        document.documentElement.classList.remove("booth-loading");
        return;
      }
      if(result.error){
        const e=result.error;
        $("boothStatusTitle").textContent=offline(e)?"학교 프레임을 받지 못했어요":"학교 프레임을 열 수 없어요";
        $("boothStatusHint").textContent=offline(e)?"인터넷 연결을 확인하고 다시 열기를 눌러 주세요. 지금 바로 찍으려면 기본 프레임으로 시작할 수 있어요.":e.message;
        $("boothRetry").hidden=!offline(e);$("boothBasic").hidden=false;
        await basic;
      }
      // Basic frame: the default booth with free settings. Saving and QR still work; school printing does not.
      document.documentElement.classList.add("booth-fallback");
      try{await SchoolKit.load();}catch{/* The built-in defaults remain. */}
      applySchool({printing:{mode:"off"}});
      // If the school link answers after all, it must not swap the frame artwork in the middle of a shoot.
      opening.then(()=>SchoolKit.load().then(()=>applySchool(),()=>{}),()=>{});
      intros[0]="학교 프레임을 받지 못해 기본 프레임으로 열었어요. 찍고 꾸민 사진은 그대로 저장할 수 있어요.";
      $("pageIntro").textContent=intros[0];
      document.documentElement.classList.remove("booth-loading");
      return;
    }
    startSchoolEditor({getSetup:()=>({theme:state.theme,layout:state.layout}),getPhotos:()=>editingFrame?state.photos:examples,onChange:applySchool,notify:toast});
    $("schoolButton").disabled=$("addCustom").disabled=$("makeBoothLink").disabled=$("makeSchoolLink").disabled=true;
    try{await SchoolKit.load();applySchool();}
    catch(e){toast(e.message||"기본 사진관 설정으로 열었어요.");}
    finally{$("schoolButton").disabled=$("addCustom").disabled=$("makeBoothLink").disabled=$("makeSchoolLink").disabled=false;}
  }
  const schoolReady=loadSchool();
  drawSetup();
  P.samples().then(images=>{examples=images;drawSetup();}).catch(()=>toast("예시 사진을 열지 못했어요. 촬영과 사진 불러오기는 사용할 수 있어요."));
  document.fonts?.ready.then(()=>{drawSetup();queueResult();});
  loadShareInfo();
  showRescue();
})();
