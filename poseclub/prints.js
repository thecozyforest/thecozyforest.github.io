"use strict";

window.PrintStudio = (() => {
  const themes = [
    {id:"milk", name:"밀크 화이트", paper:"#fffcf4", ink:"#272630", accent:"#4a50ce", pattern:"plain"},
    {id:"black", name:"클래식 블랙", paper:"#24242c", ink:"#fffaf1", accent:"#e8e6ef", pattern:"plain"},
    {id:"cherry", name:"체리 체크", paper:"#f7e8e1", ink:"#702539", accent:"#ab5469", pattern:"check"},
    {id:"cobalt", name:"코발트 스타", paper:"#394d82", ink:"#fff8e9", accent:"#d3dcf2", pattern:"star"},
    {id:"lilac", name:"라일락 꽃밭", paper:"#e9e1ea", ink:"#5b415c", accent:"#a488a5", pattern:"flower"},
    {id:"clover", name:"네잎클로버", paper:"#e3ead7", ink:"#344733", accent:"#7b9274", pattern:"clover"},
    {id:"peach", name:"복숭아 하트", paper:"#f6dcd1", ink:"#794535", accent:"#c78b79", pattern:"heart"},
    {id:"film", name:"레트로 필름", paper:"#353638", ink:"#ffe4ae", accent:"#e6c694", pattern:"film"}
  ];
  const layouts = [
    {id:"vertical", name:"세로 네컷", short:"세로형 · 4컷", w:800, h:2216, pad:32, gap:16, cols:1},
    {id:"horizontal", name:"가로 네컷", short:"가로형 · 4컷", w:2880, h:660, pad:38, gap:18, cols:4},
    {id:"grid", name:"격자 네컷", short:"2 × 2", w:1600, h:1224, pad:40, gap:22, cols:2},
    {id:"focus", name:"큰 컷 하나", short:"한 컷 크게", w:1280, h:1300, pad:38, gap:20, cols:3},
    {id:"duo-v", name:"세로 두컷", short:"세로 두 컷", w:800, h:1224, pad:32, gap:16, cols:1, count:2},
    {id:"duo-h", name:"가로 두컷", short:"가로 두 컷", w:1600, h:720, pad:40, gap:22, cols:2, count:2}
  ];
  const stickerTypes = [
    {id:"heart",name:"하트"}, {id:"star",name:"별"}, {id:"flower",name:"데이지"},
    {id:"spark",name:"반짝이"}, {id:"smile",name:"스마일"}, {id:"clover",name:"클로버"},
    {id:"moon",name:"초승달"}, {id:"note",name:"음표"}, {id:"ribbon",name:"리본"}
  ];
  const filterNames = {natural:"원본",mono:"흑백",film:"필름",soft:"소프트"};
  const themeBy = id => themes.find(x=>x.id===id) || themes[0];
  const layoutBy = id => layouts.find(x=>x.id===id) || layouts[0];
  const builtInCount=themes.length;
  let brand={printName:"Pose Club",logo:""};
  function configure(profile) {
    brand=profile.brand;
    themes.splice(builtInCount,themes.length-builtInCount,...profile.frames);
  }
  const availableThemes=layout=>themes.filter(t=>!t.layout||t.layout==="all"||t.layout===layout);

  function placeImage(context,image,box,mode,crop) {
    if(!image)return;
    const pixelsWide=image.videoWidth??image.naturalWidth??image.width;
    const pixelsHigh=image.videoHeight??image.naturalHeight??image.height;
    if(!pixelsWide||!pixelsHigh||box.w<=0||box.h<=0)return;
    const fitWidth=box.w/pixelsWide, fitHeight=box.h/pixelsHigh;
    const fill=mode==="cover";
    const scale=fill?Math.max(fitWidth,fitHeight)*(crop?.zoom??1):Math.min(fitWidth,fitHeight);
    const width=pixelsWide*scale,height=pixelsHigh*scale;
    context.save();
    if(fill){
      const windowPath=new Path2D();
      windowPath.rect(box.x,box.y,box.w,box.h);
      context.clip(windowPath);
    }
    context.drawImage(image,box.x+(box.w-width)*(crop?.x??.5),box.y+(box.h-height)*(crop?.y??.5),width,height);
    context.restore();
  }
  const contain=(g,image,box)=>placeImage(g,image,box,"contain");
  const cover=(g,image,box,crop)=>placeImage(g,image,box,"cover",crop);

  function slots(layout) {
    const {w,pad,gap,cols} = layout;
    const inside = w - pad*2;
    if (layout.id === "focus") {
      const width = (inside-2*gap)/3;
      const mainH = inside*2/3;
      return [{x:pad,y:pad,w:inside,h:mainH}, ...[0,1,2].map(i=>({x:pad+i*(width+gap),y:pad+mainH+gap,w:width,h:width*2/3}))];
    }
    const width = (inside-(cols-1)*gap)/cols, height = width*2/3;
    return Array.from({length:layout.count??4},(_,i)=>({x:pad+(i%cols)*(width+gap),y:pad+Math.floor(i/cols)*(height+gap),w:width,h:height}));
  }

  function disk(g,x,y,r,color) {
    g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=color;g.fill();
  }
  function starPath(g,points,outer,inner) {
    g.beginPath();
    for (let i=0;i<points*2;i++) {
      const a=-Math.PI/2+i*Math.PI/points, r=i%2?inner:outer;
      if (i===0) g.moveTo(Math.cos(a)*r,Math.sin(a)*r); else g.lineTo(Math.cos(a)*r,Math.sin(a)*r);
    }
    g.closePath();
  }
  function heartPath(g) {
    g.beginPath();g.moveTo(0,37);g.bezierCurveTo(-8,29,-41,9,-40,-14);
    g.bezierCurveTo(-38,-36,-12,-43,0,-21);g.bezierCurveTo(14,-43,41,-36,40,-13);
    g.bezierCurveTo(40,8,15,30,0,37);g.closePath();
  }
  function shape(g,type,color,outlined=false) {
    const stroke = () => {g.fillStyle=color;g.fill();if(outlined)g.stroke();};
    g.lineWidth=3.4;g.lineJoin="round";g.lineCap="round";g.strokeStyle="#37363f";
    if (type==="heart") {heartPath(g);stroke();}
    if (type==="star" || type==="spark") {starPath(g,type==="star"?5:4,41,type==="star"?20:11);stroke();}
    if (type==="flower"||type==="clover") {
      const count=type==="flower"?7:4;
      for(let i=0;i<count;i++){
        g.save();g.rotate((i+.5)*2*Math.PI/count);g.beginPath();g.ellipse(0,-19,15,23,0,0,Math.PI*2);stroke();g.restore();
      }
      disk(g,0,0,type==="flower"?13:9,type==="flower"&&outlined?"#f3cd57":color);
    }
    if(type==="moon"){
      g.beginPath();g.moveTo(17,-35);g.bezierCurveTo(-33,-52,-56,17,-12,35);g.bezierCurveTo(8,45,30,33,37,15);g.bezierCurveTo(3,28,-12,-15,17,-35);g.closePath();stroke();
    }
    if(type==="note"){
      g.beginPath();g.moveTo(-7,17);g.lineTo(-7,-34);g.quadraticCurveTo(29,-26,27,-4);g.quadraticCurveTo(16,-14,1,-14);g.lineTo(1,20);g.bezierCurveTo(0,38,-33,42,-32,26);g.bezierCurveTo(-31,17,-16,12,-7,17);g.closePath();stroke();
    }
    if(type==="ribbon"){
      for(const side of [-1,1]){g.save();g.scale(side,1);g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(45,-42,36,-6);g.quadraticCurveTo(43,29,0,7);g.closePath();stroke();g.restore();}
      disk(g,0,2,8,color);if(outlined)g.stroke();
    }
    if(type==="smile"){
      disk(g,0,0,38,color);if(outlined)g.stroke();
      disk(g,-12,-6,3.6,"#37363f");disk(g,12,-6,3.6,"#37363f");
      g.beginPath();g.arc(0,0,19,.18*Math.PI,.82*Math.PI);g.stroke();
    }
  }
  const colors={heart:"#ff90a5",star:"#f8d765",flower:"#fff9ed",spark:"#b8afff",smile:"#e2ed75",clover:"#8fc59d",moon:"#f5d395",note:"#94bdcf",ribbon:"#e6a4ae"};
  function sticker(g,type,x,y,size,angle=0,color=colors[type]) {
    g.save();g.translate(x,y);g.rotate(angle);g.scale(size/90,size/90);shape(g,type,color,true);g.restore();
  }
  function pattern(g,theme,w,h,unit) {
    g.fillStyle=theme.paper;g.fillRect(0,0,w,h);
    if(theme.pattern==="plain")return;
    g.save();
    if(theme.pattern==="check"){
      g.fillStyle=theme.accent;g.globalAlpha=.38;
      for(let x=0;x<w;x+=unit*2) g.fillRect(x,0,unit,h);
      for(let y=0;y<h;y+=unit*2) g.fillRect(0,y,w,unit);
    } else if(theme.pattern==="film"){
      g.fillStyle=theme.accent;
      for(let x=unit*.25;x<w;x+=unit*1.55){
        g.fillRect(x,unit*.16,unit*.8,unit*.35);g.fillRect(x,h-unit*.51,unit*.8,unit*.35);
      }
      for(let y=unit*1.45;y<h-unit*.9;y+=unit*1.75){
        g.fillRect(unit*.15,y,unit*.28,unit*.7);g.fillRect(w-unit*.43,y,unit*.28,unit*.7);
      }
    } else {
      const step=unit*2.9;
      for(let row=0;row*step<h+step;row++) {
        for(let col=-1;col*step<w+step;col++){
          const x=(col+.45+(row%2)*.5)*step,y=(row+.45)*step;
          g.save();g.translate(x,y);g.rotate((col+row)%2*.32);g.scale(unit/93,unit/93);shape(g,theme.pattern,theme.accent);g.restore();
          if(theme.pattern==="star")disk(g,x+unit,y+unit,unit*.08,theme.ink);
        }
      }
    }
    g.restore();
  }

  const toneCache=new WeakMap();
  function toned(source,opts,quality) {
    const {filter="natural", light=0, warmth=0, portrait=0}=opts;
    if(filter==="natural"&&!light&&!warmth&&!portrait)return source;
    const key=[filter,light,warmth,portrait,quality].join("/");
    let cache=toneCache.get(source);
    if(!cache){cache=new Map();toneCache.set(source,cache);}
    if(cache.has(key))return cache.get(key);
    const k=Math.min(1,quality/Math.max(source.width,source.height));
    const c=document.createElement("canvas");c.width=Math.max(1,Math.round(source.width*k));c.height=Math.max(1,Math.round(source.height*k));
    const g=c.getContext("2d",{willReadFrequently:true});g.drawImage(source,0,0,c.width,c.height);
    const buf=g.getImageData(0,0,c.width,c.height), px=buf.data;
    const contrast={natural:1,mono:1.07,film:.92,soft:.87}[filter]||1;
    const rgb={natural:[0,0,0],mono:[0,0,0],film:[12,4,-9],soft:[9,6,10]}[filter]||[0,0,0];
    const lift=light*1.5;
    const lut=rgb.map((v,channel)=>{
      const arr=new Uint8ClampedArray(256), tint=filter==="mono"?0:[warmth*.88,0,-warmth*.88][channel];
      for(let i=0;i<256;i++)arr[i]=(i-128)*contrast+128+lift+v+tint;
      return arr;
    });
    const mono=filter==="mono";
    const strength=portrait/100;
    for(let i=0;i<px.length;i+=4){
      const r=px[i],g=px[i+1],b=px[i+2];
      const luminance=(mono||strength)?r*.299+g*.587+b*.114:0;
      let boost=0;
      if(strength){
        // Weight warm midtones smoothly. Keep black, highlights and strongly saturated colors.
        const warm=Math.max(0,Math.min(1,(r-b)/(luminance+1)*4,(r-g)/(luminance+1)*8));
        const saturation=(Math.max(r,g,b)-Math.min(r,g,b))/(Math.max(r,g,b)+1);
        const tone=Math.max(0,Math.min(1,(.85-saturation)*4,(g-b+10)/14));
        boost=strength*35*warm*tone*Math.min(1,luminance/45)*Math.pow(1-luminance/255,1.2);
      }
      const grey=Math.round(luminance);
      px[i]=lut[0][mono?grey:r]+boost;px[i+1]=lut[1][mono?grey:g]+boost;px[i+2]=lut[2][mono?grey:b]+boost;
    }
    g.putImageData(buf,0,0);if(cache.size>=3)cache.delete(cache.keys().next().value);cache.set(key,c);return c;
  }
  function dateText(date) {
    return [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join(".");
  }
  function print(canvas,photos,opts,maxSide=2300) {
    const layout=layoutBy(opts.layout),theme=opts.themeOverride||themeBy(opts.theme);
    const {w,h,pad}=layout, scale=Math.min(1,maxSide/Math.max(w,h));
    const cw=Math.round(w*scale),ch=Math.round(h*scale);
    if(canvas.width!==cw)canvas.width=cw;if(canvas.height!==ch)canvas.height=ch;
    const g=canvas.getContext("2d");g.setTransform(cw/w,0,0,ch/h,0,0);g.imageSmoothingQuality="high";
    const unit=layout.id==="horizontal"?32:Math.min(w,h)*.046;
    pattern(g,theme,w,h,unit);
    const rects=slots(layout);
    for(const [i,rect] of rects.entries()){
      if(photos[i])cover(g,toned(photos[i],opts,Math.max(220,Math.ceil(Math.max(rect.w,rect.h)*scale*(opts.crops?.[i]?.zoom??1)))),rect,opts.crops?.[i]);
      else {g.fillStyle="#dcdbe4";g.fillRect(rect.x,rect.y,rect.w,rect.h);}
    }
    const overlay=opts.overlayImage||window.SchoolKit?.image(theme.overlay);
    if(overlay)contain(g,overlay,{x:0,y:0,w,h});
    const last=rects[rects.length-1], bottom=last.y+last.h, band=h-bottom, center=bottom+band*.48;
    const title=opts.caption?.trim()||brand.printName, custom=!!opts.caption?.trim()||title!=="Pose Club";
    const logo=window.SchoolKit?.image(brand.logo), logoSize=logo?Math.min(band*.44,w*.11):0, logoGap=logo?logoSize*.25:0;
    const size=Math.min(band*.39,Math.min(w,h)*.093);
    const fontId=brand.captionFont||"auto";
    g.font=CaptionFonts.style(fontId,size,custom);
    g.textBaseline="alphabetic";
    const maxWidth=w-pad*2-14-logoSize-logoGap, metrics=g.measureText(title);
    const inkHeight=metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent;
    const fit=Math.min(1,maxWidth/(metrics.width||1),fontId==="auto"?1:band*.48/(inkHeight||1));
    if(fit<1)g.font=CaptionFonts.style(fontId,size*fit,custom);
    g.textAlign="center";g.textBaseline="middle";
    const textW=Math.min(maxWidth,g.measureText(title).width), groupW=textW+logoSize+logoGap;
    if(theme.pattern!=="plain"&&theme.pattern!=="film"){g.save();g.fillStyle=theme.paper;const tw=Math.min(w,groupW+pad*1.4);g.fillRect((w-tw)/2,bottom+band*.12,tw,band*.77);g.restore();}
    if(logo)contain(g,logo,{x:(w-groupW)/2,y:center-logoSize/2-3,w:logoSize,h:logoSize});
    let baseline=center-3;
    if(fontId!=="auto"){
      g.textBaseline="alphabetic";
      const ink=g.measureText(title);
      baseline+=(ink.actualBoundingBoxAscent-ink.actualBoundingBoxDescent)/2;
    }
    g.fillStyle=theme.ink;g.fillText(title,(w+logoSize+logoGap)/2,baseline,maxWidth);
    g.textBaseline="middle";
    g.font="600 "+Math.min(size*.37,band*.16)+"px Bricolage,Arial,sans-serif";
    g.fillText(dateText(opts.date||new Date()),w/2,bottom+band*.78);
    for(const s of opts.stickers||[])sticker(g,s.type,s.x*w,s.y*h,s.size*Math.min(w,h),s.angle,s.color);
    for(const stroke of opts.ink||[])BoothInk.draw(g,stroke,w,h);
    g.setTransform(1,0,0,1,0,0);
  }
  async function samples() {
    const img=new Image();img.src="./assets/poses.webp";await img.decode();
    const w=Math.floor(img.naturalWidth/2),h=Math.floor(img.naturalHeight/2);
    return [0,1,2,3].map(i=>{
      const c=document.createElement("canvas");c.width=w;c.height=h;
      c.getContext("2d").drawImage(img,i%2*w,Math.floor(i/2)*h,w,h,0,0,w,h);return c;
    });
  }
  function template(canvas,layoutId,theme) {
    const layout=layoutBy(layoutId);canvas.width=layout.w;canvas.height=layout.h;
    const g=canvas.getContext("2d");
    pattern(g,theme,layout.w,layout.h,layout.id==="horizontal"?32:Math.min(layout.w,layout.h)*.046);
    for(const r of slots(layout))g.clearRect(Math.round(r.x),Math.round(r.y),Math.round(r.w),Math.round(r.h));
  }
  return {themes,layouts,stickerTypes,stickerColors:colors,filterNames,themeBy,layoutBy,slots,pattern,sticker,print,cover,contain,samples,dateText,configure,availableThemes,template};
})();
