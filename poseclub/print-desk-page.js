"use strict";
(()=>{
  const $=id=>document.getElementById(id);
  const status=msg=>{$("deskMessage").textContent=msg;}, setupStatus=msg=>{$("deskSetupStatus").textContent=msg;};
  const said=(e,fallback)=>e?.message?.endsWith("요.")?e.message:fallback;
  const expiredDesk="이 출력대 연결이 끝났어요. 부서 이름을 다시 등록하고 학생용 QR을 새로 띄워 주세요.";
  let current=null,photoUrl="",ticket="",epoch=0,busy=false,previewTimer;
  const schoolCode=new URLSearchParams(location.search).get("school");
  let school=null,shareEpoch=0,boardAbout="",brandName="";
  const dateText=time=>new Intl.DateTimeFormat("ko-KR",{month:"long",day:"numeric",hour:"numeric",minute:"2-digit"}).format(time);
  function resetShare(){
    ++shareEpoch;$("makeDepartmentQr").disabled=false;$("makeDepartmentQr").hidden=false;
    $("departmentQrResult").hidden=true;$("departmentStudentUrl").value="";$("departmentQrExpiry").textContent="";
    $("departmentBoardLink").removeAttribute("href");$("departmentQrImage").removeAttribute("src");$("departmentQrStatus").textContent="";
  }
  function clearPreview(){
    ++epoch;clearTimeout(previewTimer);ticket="";
    document.body.classList.remove("desk-printing");
    $("deskPreview").hidden=true;
    for(const id of ["deskPhoto","deskPaper"])$(id).removeAttribute("src");
    if(photoUrl)URL.revokeObjectURL(photoUrl);
    photoUrl="";
  }
  function setDesk(desk){
    if(current?.key!==desk?.key)resetShare();
    clearPreview();current=desk||null;
    // Later steps stay visible but inactive, so a first-time desk can see what comes next.
    $("departmentShare").hidden=!school;$("ticketPanel").hidden=false;
    for(const id of ["departmentShare","ticketPanel"])$(id).classList.toggle("waiting",!desk);
    $("departmentShareTitle").textContent=desk?desk.name+" 학생용 QR":"학생용 QR";
    $("makeDepartmentQr").disabled=!desk;
    $("deskControls").hidden=!desk;$("ticketForm").hidden=!desk;
    if(!desk){status("");return;}
    $("activeDesk").value=desk.key;$("deskEnabled").checked=desk.enabled;
    try{sessionStorage.setItem("poseclub-active-print-desk",desk.key);}catch{/* Selection still works for this visit. */}
    $("ticketInput").value="";$("ticketInput").disabled=$("lookupTicket").disabled=!desk.enabled;
    status(desk.enabled?desk.name+" 출력대를 열었어요. 학생이 보여 준 번호를 입력하세요.":desk.name+" 인쇄를 잠시 중지했어요. 다시 체크하면 같은 QR로 접수할 수 있어요.");
  }
  async function list(preferred){
    const desks=await PrintDesks.list();
    $("activeDesk").replaceChildren(...desks.map(d=>new Option(d.name,d.key)));
    const first=!desks.length;
    $("addDesk").open=first;$("addDesk").classList.toggle("first-desk",first);
    $("deskSetupTitle").textContent=first?"출력대 등록":"출력대 정하기";
    $("deskSetupHint").hidden=!first;
    setDesk(desks.find(d=>d.key===preferred)||desks[0]);
    if(first)setupStatus("프린터를 연결한 뒤 부서 이름을 적고 등록하세요.");
  }
  // Extend the 30-day registration whenever staff open the desk, and say plainly when it was lost.
  async function refreshDesk(){
    const desk=current;if(!desk)return;
    try{
      const fresh=await PrintDesks.renew(desk);
      if(current===desk&&fresh.enabled!==desk.enabled)setDesk(fresh);else if(current===desk)current={...desk,enabled:fresh.enabled};
    }catch(e){if(current===desk)setupStatus(e.code==="expired"?expiredDesk:said(e,"출력대 상태를 확인하지 못했어요. 인터넷 연결을 확인해 주세요."));}
  }
  const storageError=()=>setupStatus("이 브라우저에 출력대 설정을 저장할 수 없어요. 시크릿 창이 아닌 일반 브라우저 창에서 다시 열어 주세요.");
  $("registerDesk").onsubmit=async e=>{
    e.preventDefault();const name=$("deskName").value.trim();if(!name)return;
    $("createDesk").disabled=true;setupStatus("출력대를 등록하고 있어요.");
    try{const desk=await PrintDesks.create(name);await list(desk.key);$("deskName").value="";setupStatus(desk.name+" 출력대를 이 노트북에 등록했어요.");}
    catch(e){setupStatus(said(e,"출력대를 등록하지 못했어요. 인터넷 연결과 브라우저 저장 권한을 확인해 주세요."));}finally{$("createDesk").disabled=false;}
  };
  $("activeDesk").onchange=async()=>{
    const key=$("activeDesk").value;resetShare();$("makeDepartmentQr").disabled=true;setupStatus("");
    try{const desk=await PrintDesks.get(key);if($("activeDesk").value===key){setDesk(desk);await refreshDesk();}}catch{storageError();}
  };
  $("makeDepartmentQr").onclick=async()=>{
    if(!school||!current||$("makeDepartmentQr").disabled)return;
    const seq=++shareEpoch,desk=current;
    $("makeDepartmentQr").disabled=true;$("departmentQrStatus").textContent="이 부서의 입장 QR을 만들고 있어요.";
    try{
      const result=await BoothLinks.publishDepartment(school,desk);
      if(seq!==shareEpoch)return;
      $("departmentStudentUrl").value=result.url;
      $("departmentQrImage").src=studentQrImage(result.url);
      const board=new URL("./department-board.html",location.href);board.searchParams.set("booth",result.code);
      if(boardAbout)board.searchParams.set("about",boardAbout);
      if(brandName)board.searchParams.set("brand",brandName);
      $("departmentBoardLink").href=board.href;
      $("departmentQrExpiry").textContent=dateText(result.expires)+"까지 쓸 수 있어요.";
      $("departmentQrResult").hidden=false;$("makeDepartmentQr").hidden=true;
      $("departmentQrStatus").textContent="";
    }catch(e){if(seq===shareEpoch)$("departmentQrStatus").textContent=e.code==="expired"?expiredDesk:said(e,"QR을 만들지 못했어요. 잠시 뒤 다시 눌러 주세요.");}
    finally{if(seq===shareEpoch)$("makeDepartmentQr").disabled=false;}
  };
  // A separate window can sit on the board's extended display while this page stays on the laptop.
  $("departmentBoardLink").onclick=e=>{
    const link=$("departmentBoardLink");if(!link.href||!current)return;
    const board=window.open(link.href,"poseclub-board-"+current.station,"popup,width=1280,height=800");
    if(board){e.preventDefault();try{board.opener=null;}catch{/* The board needs no opener. */}board.focus?.();}
  };
  $("copyDepartmentLink").onclick=async()=>{
    const field=$("departmentStudentUrl");
    try{await navigator.clipboard.writeText(field.value);$("departmentQrStatus").textContent="학생 링크를 복사했어요.";}
    catch{field.focus();field.select();$("departmentQrStatus").textContent="선택한 학생 링크를 복사해 주세요.";}
  };
  $("deskEnabled").onchange=async()=>{
    if(!current)return;
    const requested=$("deskEnabled").checked;clearPreview();$("deskEnabled").disabled=true;
    try{setDesk(await PrintDesks.setEnabled(current,requested));setupStatus("");}
    catch(e){$("deskEnabled").checked=current.enabled;setupStatus(said(e,"인터넷 연결을 확인하고 다시 시도해 주세요."));}
    finally{$("deskEnabled").disabled=false;}
  };
  $("exportDesk").onclick=()=>{
    if(!current)return;
    const a=document.createElement("a"),blob=new Blob([JSON.stringify(PrintDesks.registration(current))],{type:"application/json"});
    const url=URL.createObjectURL(blob);a.href=url;a.download=current.name+"-출력대.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
  };
  $("ticketForm").onsubmit=async e=>{
    e.preventDefault();if(!current?.enabled||busy)return;
    clearPreview();
    const number=$("ticketInput").value.replace(/[-\s]/g,"");
    if(!/^\d{11}$/.test(number)){status("숫자 11자리를 모두 입력해 주세요.");return;}
    const desk=current,seq=epoch;busy=true;$("lookupTicket").disabled=true;status("사진을 확인하고 있어요.");
    try{
      if(!await PrintDesks.enabled(desk))throw new Error("paused");
      if(await PrintDesks.completed(desk.key,number))throw new Error("done");
      const blob=await PhotoPickup.receiveTicket(desk,number);
      if(seq!==epoch)return;
      photoUrl=URL.createObjectURL(blob);$("deskPhoto").src=photoUrl;$("deskPaper").src=photoUrl;
      await Promise.all([$("deskPhoto").decode(),$("deskPaper").decode()]);
      if(seq!==epoch)return;
      ticket=number;$("deskPreview").hidden=false;status(desk.name+" 출력용 사진을 확인해 주세요.");
      previewTimer=setTimeout(()=>{clearPreview();status("열어 둔 사진을 닫았어요.");},600000);
    }catch(err){
      if(seq!==epoch)return;clearPreview();
      const messages={done:"이미 처리 완료한 접수번호예요.",paused:"이 부서의 인쇄가 중지됐어요.",network:"인터넷 연결을 확인한 뒤 다시 시도해 주세요."};
      if(err.code==="expired")status(expiredDesk);
      else status(messages[err.message]||"이 출력대의 접수번호인지 확인해 주세요. 발급 후 10분이 지나면 학생이 같은 버튼으로 새 번호를 받아야 해요.");
    }finally{busy=false;$("lookupTicket").disabled=!current?.enabled;}
  };
  $("deskPrint").onclick=async()=>{
    if(!ticket||busy)return;
    const seq=epoch;busy=true;
    try{
      const enabled=await PrintDesks.enabled(current);
      if(seq!==epoch)return;
      if(!enabled||await PrintDesks.completed(current.key,ticket)){clearPreview();status("출력이 중지됐거나 이미 처리한 번호예요.");return;}
      if(seq!==epoch)return;
      document.body.classList.add("desk-printing");window.print();
    }catch{document.body.classList.remove("desk-printing");status("인쇄 창을 열지 못했어요. 브라우저의 프린터 설정을 확인해 주세요.");}
    finally{busy=false;}
  };
  window.addEventListener("afterprint",()=>document.body.classList.remove("desk-printing"));
  $("finishTicket").onclick=async()=>{
    if(!ticket||busy)return;busy=true;const seq=epoch;
    try{
      await PrintDesks.complete(current.key,ticket);
      if(seq===epoch){clearPreview();$("ticketInput").value="";status("처리 완료했어요. 다음 학생의 번호를 입력하세요.");$("ticketInput").focus();}
    }catch{storageError();}finally{busy=false;}
  };
  $("closePreview").onclick=()=>{clearPreview();status("사진을 닫았어요.");};
  async function syncDesk(){
    const desk=current;if(!desk||busy||$("deskEnabled").disabled)return;
    try{
      const on=await PrintDesks.enabled(desk);
      if(current===desk&&on!==desk.enabled)setDesk({...desk,enabled:on});
    }catch(e){if(current===desk)setupStatus(e.code==="expired"?expiredDesk:said(e,"출력대 상태를 확인해 주세요."));}
  }
  let remembered;
  try{remembered=sessionStorage.getItem("poseclub-active-print-desk");}catch{/* Optional preference. */}
  window.addEventListener("focus",syncDesk);
  async function start(){
    if(schoolCode!==null){
      $("deskTitle").textContent="부서 사진관 운영";$("deskIntro").textContent="학교 설정을 여는 중이에요.";
      $("standaloneTools").hidden=true;
      try{
        // A school Wi-Fi hiccup is retried; a cut or expired link is reported at once.
        const network=e=>!e?.message?.endsWith("요.")||e.message.includes("인터넷");
        for(let attempt=0;;attempt++){
          try{school=await BoothLinks.openSchool(schoolCode,location.hash.slice(1));break;}
          catch(e){if(attempt>=2||!network(e))throw e;await new Promise(r=>setTimeout(r,attempt?3000:1000));}
        }
        const profile=SchoolKit.profile();PrintStudio.configure(profile);SchoolKit.applyBrand(profile.brand);
        const c=school.capture,font=profile.fonts.find(f=>f.id===profile.brand.captionFont)?.name||CaptionFonts.choices[profile.brand.captionFont];
        brandName=profile.brand.name;
        $("deskTitle").textContent=profile.brand.name+" · 부서 운영";
        document.title=profile.brand.name+" · 부서 운영";
        $("deskIntro").textContent="프린터를 연결한 이 노트북에서 출력대를 정하고 학생용 QR을 띄우세요. 학생이 접수번호를 보여 주면 오른쪽에서 인쇄해요.";
        const frame=PrintStudio.themeBy(school.theme).name+" · "+PrintStudio.layoutBy(school.layout).name;
        const capture=(c.mode==="manual"?"직접":"자동")+" · "+c.target+"장 · "+(c.timer===0?"즉시":c.timer+"초");
        $("presetFrame").textContent=frame+" · "+font;
        $("presetCapture").textContent=capture+" · 촬영 설정 잠김";
        boardAbout=frame+" · "+capture;
        $("schoolPreset").hidden=false;
      }catch(e){
        const offline=!e?.message?.endsWith("요.")||e.message.includes("인터넷");
        $("deskIntro").textContent=offline?"학교 설정을 받지 못했어요. 인터넷 연결을 확인한 뒤 다시 열기를 눌러 주세요.":e.message;
        $("deskRetry").hidden=!offline;$("deskRetry").onclick=()=>location.reload();
        return;
      }
    }else{
      $("deskIntro").textContent="학생용 링크 하나로 운영할 때 쓰는 출력대예요. 이 노트북에 연결한 프린터로 학생 사진을 인쇄해요.";
    }
    $("deskSetupPanel").hidden=false;$("registerDesk").hidden=false;
    await list(remembered);await refreshDesk();PrintDesks.clearExpired().catch(()=>{});
  }
  start().catch(storageError);
})();
