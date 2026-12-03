"use strict";

window.startCutPicker=function({state,shots,chosen,cropByShot,thumb,showDialog,closeDialog}){
  const P=window.PrintStudio, el=id=>document.getElementById(id);
  const tray=el("candidates"), slots=el("pickSlots");
  let active=null;

  function control(className,action){
    const button=document.createElement("button");
    button.type="button";button.className=className;button.onclick=action;
    return button;
  }
  function swap(first,second){
    [chosen[first],chosen[second]]=[chosen[second],chosen[first]];
  }
  function tapSlot(index){
    if(active===null)active=index;
    else{
      if(active!==index)swap(active,index);
      active=null;
    }
    update();
  }
  function tapShot(index){
    const previous=chosen.indexOf(index);
    if(active!==null){
      if(previous===-1)chosen[active]=index;
      else swap(previous,active);
      active=null;
    }else if(previous!==-1)chosen[previous]=null;
    else{
      const empty=chosen.indexOf(null);
      if(empty===-1){
        el("pickHint").textContent="빈칸이 없어요. 미리보기에서 바꿀 칸을 먼저 눌러 주세요.";
        return;
      }
      chosen[empty]=index;
    }
    update();
  }
  function update(){
    const count=chosen.filter(i=>i!==null).length;
    el("pickCount").textContent=count+" / "+chosen.length;
    el("pickHint").textContent=active!==null?(active+1)+"번 칸에 넣을 사진이나 자리를 바꿀 다른 칸을 누르세요.":count===chosen.length?"고른 사진을 다시 누르면 뺄 수 있어요.":"원하는 사진을 누르면 빈칸부터 채워져요.";
    el("confirmPicks").disabled=count!==chosen.length;
    el("adjustCrop").hidden=active===null||chosen[active]===null;
    Array.from(tray.children).forEach((b,index)=>{
      const n=chosen.indexOf(index);
      b.setAttribute("aria-pressed",String(n!==-1));
      b.setAttribute("aria-label",(index+1)+"번째 사진"+(n===-1?"":", "+(n+1)+"번 칸에 선택됨"));
      b.lastChild.textContent=n===-1?"":(n+1)+"번 칸";
    });
    Array.from(slots.children).forEach((b,i)=>{
      b.setAttribute("aria-pressed",String(active===i));
      b.setAttribute("aria-label",(i+1)+"번 칸, "+(chosen[i]===null?"비어 있음":(chosen[i]+1)+"번째 사진"));
      b.classList.toggle("empty",chosen[i]===null);
    });
    P.print(el("pickCanvas"),state.photos,state,1200);
  }
  function open(){
    active=null;
    const layout=P.layoutBy(state.layout);
    el("pickBoard").dataset.layout=layout.id;
    el("pickPaper").style.setProperty("--paper-ratio",String(layout.w/layout.h));
    el("pickTheme").textContent=P.themeBy(state.theme).name+" · "+layout.name;
    slots.replaceChildren(...P.slots(layout).map((r,i)=>{
      const b=control("pick-slot",()=>tapSlot(i)), n=document.createElement("span");
      Object.assign(b.style,{left:100*r.x/layout.w+"%",top:100*r.y/layout.h+"%",width:100*r.w/layout.w+"%",height:100*r.h/layout.h+"%"});
      n.textContent=String(i+1);b.append(n);return b;
    }));
    tray.replaceChildren(...shots.map((shot,i)=>{
      const b=control("candidate",()=>tapShot(i)),num=document.createElement("span"),badge=document.createElement("strong");
      num.textContent=String(i+1);num.className="shot-number";
      b.append(thumb(shot),num,badge);return b;
    }));
    update();
  }

  el("adjustCrop").onclick=()=>{
    if(active===null||chosen[active]===null)return;
    const index=chosen[active],image=shots[index],r=P.slots(P.layoutBy(state.layout))[active];
    const draft={zoom:1,x:.5,y:.5,...cropByShot[index]};
    const form=document.createElement("div");form.className="crop-editor";
    const preview=document.createElement("canvas");preview.width=720;preview.height=Math.round(720*r.h/r.w);preview.setAttribute("aria-label","이 칸에 들어갈 사진 영역");
    const hint=document.createElement("p");hint.className="tool-hint";hint.textContent="사진을 끌어 얼굴 위치를 맞추세요. 확대하면 더 움직일 수 있어요.";
    form.append(preview,hint);
    const g=preview.getContext("2d"), ranges={};
    for(const [key,title,min,max] of [["zoom","확대",100,200],["x","좌우 위치",0,100],["y","위아래 위치",0,100]]){
      const label=document.createElement("label"),input=document.createElement("input");
      label.textContent=title;input.type="range";input.min=min;input.max=max;input.step=1;
      input.oninput=()=>{draft[key]=Number(input.value)/100;draw();};
      label.append(input);form.append(label);ranges[key]=input;
    }
    function overflow(){
      const scale=Math.max(preview.width/image.width,preview.height/image.height)*draft.zoom;
      return {x:Math.max(0,image.width*scale-preview.width),y:Math.max(0,image.height*scale-preview.height)};
    }
    function draw(){
      P.cover(g,image,{x:0,y:0,w:preview.width,h:preview.height},draft);
      const room=overflow();
      for(const [key,input] of Object.entries(ranges)){
        input.value=Math.round(draft[key]*100);
        input.disabled=key!=="zoom"&&room[key]<1;
      }
    }
    let drag=null;
    preview.onpointerdown=e=>{
      if(!e.isPrimary)return;
      drag={x:e.clientX,y:e.clientY,startX:draft.x,startY:draft.y};
      preview.setPointerCapture(e.pointerId);
    };
    preview.onlostpointercapture=()=>{drag=null;};
    preview.onpointermove=e=>{
      if(!drag||!e.isPrimary)return;
      const room=overflow(),bounds=preview.getBoundingClientRect();
      if(room.x>=1)draft.x=Math.max(0,Math.min(1,drag.startX-(e.clientX-drag.x)*preview.width/bounds.width/room.x));
      if(room.y>=1)draft.y=Math.max(0,Math.min(1,drag.startY-(e.clientY-drag.y)*preview.height/bounds.height/room.y));
      draw();
    };
    const actions=document.createElement("div");actions.className="dialog-actions";
    const reset=control("utility-btn",()=>{Object.assign(draft,{zoom:1,x:.5,y:.5});draw();});reset.textContent="가운데로 초기화";
    const save=control("btn primary",()=>{cropByShot[index]=draft;closeDialog();update();});save.textContent="구도 적용";
    actions.append(reset,save);form.append(actions);draw();showDialog((active+1)+"번 칸 구도 조정",form);
  };
  return {open};
};
