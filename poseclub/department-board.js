"use strict";
(async()=>{
  const $=id=>document.getElementById(id),params=new URLSearchParams(location.search),code=params.get("booth");
  // Display-only labels from the desk page. They never change which booth the QR opens.
  const label=key=>(params.get(key)||"").replace(/\s+/g," ").trim().slice(0,80);
  const full=$("boardFullscreen");
  if(document.fullscreenEnabled){
    full.hidden=false;
    full.onclick=()=>document.documentElement.requestFullscreen?.().catch(()=>{});
    document.addEventListener("fullscreenchange",()=>{full.hidden=!!document.fullscreenElement;});
  }
  try{
    let info;
    for(let attempt=0;;attempt++){
      try{info=await BoothLinks.departmentInfo(code);break;}
      catch(e){if(attempt>=2||(e?.message?.endsWith("요.")&&!e.message.includes("인터넷")))throw e;await new Promise(r=>setTimeout(r,attempt?3000:1000));}
    }
    const student=new URL("./",location.href);student.searchParams.set("booth",code);
    $("studentBoardQr").src=studentQrImage(student.href);$("studentBoardQr").hidden=false;
    $("boardTitle").textContent=info.name+" 사진관";document.title=info.name+" 입장 QR";
    if(label("brand")){$("boardBrand").textContent=label("brand");$("boardBrand").hidden=false;}
    $("boardMessage").hidden=true;
    $("boardPrintStep").textContent="인쇄하려면 접수번호를 "+info.name+" 담당자에게 보여 줘요.";
    $("boardSteps").hidden=false;
    if(label("about")){$("boardAbout").textContent=label("about");$("boardAbout").hidden=false;}
  }catch(e){$("boardMessage").textContent=e.message?.endsWith("요.")?e.message:"QR을 받지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.";}
})();
