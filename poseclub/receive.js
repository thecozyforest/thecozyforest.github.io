"use strict";
(() => {
  SchoolKit.load().then(()=>{const brand=SchoolKit.profile().brand;SchoolKit.applyBrand(brand);document.title="내 사진 받기 · "+brand.name;}).catch(()=>{});
  const id=new URLSearchParams(location.search).get("id")||"", img=document.getElementById("receivedImage"),status=document.getElementById("receiveStatus");
  const expired=()=>{document.getElementById("receiveTitle").textContent="사진을 열 수 없어요";status.textContent="받을 시간이 지났거나 주소가 잘못됐어요. 사진관에서 QR을 다시 만들어 주세요.";};
  const fragment=location.hash.slice(1), save=document.getElementById("receiveSave");
  let url;
  img.onload=()=>{
    document.getElementById("receiveBoard").hidden=false;save.href=fragment?url:url+"?download=1";save.hidden=false;
    status.textContent="버튼을 누르거나 사진을 길게 눌러 저장하세요.";
  };
  img.onerror=expired;
  if(fragment){
    PhotoPickup.receive(fragment).then(blob=>{
      save.download=blob.type==="image/jpeg"?"pose-club.jpg":"pose-club.png";
      url=URL.createObjectURL(blob);img.src=url;
    }).catch(error=>{
      if(["expired","invalid"].includes(error.message))expired();
      else {document.getElementById("receiveTitle").textContent="사진을 불러오지 못했어요";status.textContent="인터넷 연결을 확인하고 새로고침해 주세요.";}
    });
  }else if(/^[A-Za-z0-9_-]{25,90}$/.test(id)){url="./api/photos/"+id;img.src=url;}
  else expired();
})();
