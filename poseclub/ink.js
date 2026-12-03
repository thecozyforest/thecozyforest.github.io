"use strict";

window.BoothInk=(()=>{
  function draw(g,stroke,w,h,start=0){
    const points=stroke.points;
    if(start>=points.length)return;
    const size=stroke.width*Math.min(w,h)/500;
    g.save();g.fillStyle=g.strokeStyle=stroke.color;g.lineCap=g.lineJoin="round";
    let prev=points[Math.max(0,start-1)];
    if(!start){g.beginPath();g.arc(prev.x*w,prev.y*h,size*prev.weight/2,0,Math.PI*2);g.fill();}
    for(let i=Math.max(1,start);i<points.length;i++){
      const next=points[i];
      g.beginPath();g.lineWidth=size*(prev.weight+next.weight)/2;
      g.moveTo(prev.x*w,prev.y*h);g.lineTo(next.x*w,next.y*h);g.stroke();prev=next;
    }
    g.restore();
  }
  function attach(strokes,redraw){
    const surface=document.getElementById("inkSurface"), undo=document.getElementById("undoInk"),redo=document.getElementById("redoInk");
    const undone=[];
    let pointer=null,current=null,frame=0,rendered=0;
    function sync(){undo.disabled=!strokes.length;redo.disabled=!undone.length;}
    function clear(){surface.getContext("2d").clearRect(0,0,surface.width,surface.height);}
    function paint(){
      frame=0;if(!current)return;
      draw(surface.getContext("2d"),current,surface.width,surface.height,rendered);
      rendered=current.points.length;
    }
    function append(e){
      const box=surface.getBoundingClientRect();
      if(!box.width||!box.height)return;
      const samples=e.getCoalescedEvents?.()||[];
      for(const s of samples.length?samples:[e]){
        const x=Math.min(1,Math.max(0,(s.clientX-box.left)/box.width)),y=Math.min(1,Math.max(0,(s.clientY-box.top)/box.height));
        const prev=current.points[current.points.length-1];
        const weight=s.pointerType==="pen"&&s.pressure>0 ? 0.5+s.pressure : 1;
        if(!prev||prev.x!==x||prev.y!==y)current.points.push({x,y,weight});
      }
      if(!frame)frame=requestAnimationFrame(paint);
    }
    function finish(){
      if(!current)return;
      if(current.points.length){strokes.push(current);undone.length=0;}
      pointer=null;current=null;if(frame)cancelAnimationFrame(frame);frame=0;clear();sync();redraw();
    }
    surface.onpointerdown=e=>{
      if(pointer!==null||e.button!==0)return;e.preventDefault();
      const box=surface.getBoundingClientRect(),ratio=Math.min(devicePixelRatio||1,3);
      surface.width=Math.max(1,Math.round(box.width*ratio));surface.height=Math.max(1,Math.round(box.height*ratio));
      current={color:document.getElementById("inkColor").value,width:Number(document.getElementById("inkWidth").value),points:[]};
      rendered=0;pointer=e.pointerId;surface.setPointerCapture(pointer);append(e);
    };
    surface.onpointermove=e=>{if(e.pointerId===pointer)append(e);};
    surface.onpointerup=e=>{if(e.pointerId===pointer){append(e);finish();}};
    surface.onpointercancel=surface.onlostpointercapture=e=>{if(e.pointerId===pointer)finish();};
    undo.onclick=()=>{finish();if(strokes.length)undone.push(strokes.pop());sync();redraw();};
    redo.onclick=()=>{finish();if(undone.length)strokes.push(undone.pop());sync();redraw();};
    return {finish,reset(){finish();strokes.length=undone.length=0;sync();clear();}};
  }
  return {draw,attach};
})();
