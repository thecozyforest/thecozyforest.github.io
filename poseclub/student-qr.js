"use strict";
function studentQrImage(url){
  const code=qrcode(0,"M");
  code.addData(url);code.make();
  return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(code.createSvgTag({cellSize:2,margin:8}));
}
