import QRCode from 'qrcode';

import { cardFormats,type CardFileType,type CardFormat } from '../../lib/runa-growth';

function image(src:string) {
  return new Promise<HTMLImageElement>((resolve,reject)=>{
    const asset=new Image();
    asset.onload=()=>resolve(asset);
    asset.onerror=()=>reject(new Error('Ein Gestaltungselement konnte nicht geladen werden.'));
    asset.src=src;
  });
}

function fitAsset(ctx:CanvasRenderingContext2D,asset:HTMLImageElement,x:number,y:number,width:number,height:number) {
  const scale=Math.min(width/asset.naturalWidth,height/asset.naturalHeight);
  const w=asset.naturalWidth*scale,h=asset.naturalHeight*scale;
  ctx.drawImage(asset,x+(width-w)/2,y+(height-h)/2,w,h);
}

function wrap(ctx:CanvasRenderingContext2D,text:string,width:number) {
  const lines:string[]=[];
  let line='';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate=line ? line+' '+word : word;
    if (line && ctx.measureText(candidate).width>width) {
      lines.push(line);
      line=word;
    } else line=candidate;
  }
  if (line) lines.push(line);
  return lines;
}

function centeredText(ctx:CanvasRenderingContext2D,text:string,size:number,width:number,x:number,y:number,maxLines:number) {
  const font=(px:number)=>'700 '+px+'px Comfortaa, sans-serif';
  ctx.font=font(size);
  let lines=wrap(ctx,text,width);
  while (size>18 && (lines.length>maxLines || lines.some(line=>ctx.measureText(line).width>width))) {
    size-=2;
    ctx.font=font(size);
    lines=wrap(ctx,text,width);
  }
  const lineHeight=size*1.28;
  for (const [index,line] of lines.slice(0,maxLines).entries()) ctx.fillText(line,x,y+lineHeight*index,width);
  return y+lineHeight*Math.min(maxLines,lines.length);
}

function drawQR(ctx:CanvasRenderingContext2D,url:string,maxWidth:number,centerX:number,centerY:number) {
  const {modules}=QRCode.create(url,{errorCorrectionLevel:'M'});
  const margin=4;
  const modulesWithMargin=modules.size+margin*2;
  const moduleSize=Math.floor(maxWidth/modulesWithMargin);
  const size=modulesWithMargin*moduleSize;
  const x=Math.round(centerX-size/2),y=Math.round(centerY-size/2);
  ctx.fillStyle='#fff';
  ctx.fillRect(x,y,size,size);
  ctx.fillStyle='#000';
  for (let row=0;row<modules.size;row++) {
    for (let column=0;column<modules.size;column++) {
      if (modules.get(row,column)) ctx.fillRect(x+(column+margin)*moduleSize,y+(row+margin)*moduleSize,moduleSize,moduleSize);
    }
  }
}

export async function renderGrowthCard(options: {
  format:CardFormat;fileType:CardFileType;title:string;message:string;symbol:string;details:string[];shareUrl:string;
}) {
  const {width,height}=cardFormats[options.format];
  const canvas=document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  const ctx=canvas.getContext('2d');
  if (!ctx) throw new Error('Die Karte kann in diesem Browser nicht erstellt werden.');
  const [logo,branch]=await Promise.all([
    image('/images/logo.png'),image('/images/branch.png'),
    document.fonts.load('700 48px Comfortaa').catch(()=>[])
  ]);
  const short=options.format==='landscape';
  const compact=short||options.format==='square';
  const mid=width/2;
  ctx.fillStyle='#f6f2e8';
  ctx.fillRect(0,0,width,height);
  ctx.fillStyle='#d4dfc9';
  ctx.fillRect(24,24,width-48,height-48);
  ctx.fillStyle='#faf7ef';
  ctx.fillRect(37,37,width-74,height-74);
  ctx.save();
  ctx.globalAlpha=.35;
  fitAsset(ctx,branch,52,45,width*.21,height*.35);
  ctx.translate(width,height);
  ctx.rotate(Math.PI);
  fitAsset(ctx,branch,52,45,width*.21,height*.35);
  ctx.restore();

  const logoHeight=short ? 105 : Math.min(250,height*.18);
  fitAsset(ctx,logo,mid-200,short ? 47 : height*.06,400,logoHeight);
  ctx.textAlign='center';
  ctx.textBaseline='top';
  ctx.fillStyle='#425039';
  const labelY=short ? 155 : height*.06+logoHeight+12;
  centeredText(ctx,'Zurück zu dir.',short ? 21 : 32,width*.72,mid,labelY,1);
  const symbolY=short ? 190 : height*(compact ? .28 : .30);
  centeredText(ctx,options.symbol||'✧',short ? 42 : 88,width*.72,mid,symbolY,1);
  const titleBottom=centeredText(ctx,options.title,short ? 32 : compact ? 50 : 59,width*.74,mid,symbolY+(short ? 50 : 107),2);
  const messageBottom=centeredText(ctx,options.message,short ? 18 : compact ? 26 : 33,width*.71,mid,titleBottom+10,compact ? 3 : 4);
  centeredText(ctx,options.details.join(' · '),short ? 16 : 24,width*.72,mid,messageBottom+9,2);
  const qrWidth=short ? 150 : 168;
  const qrX=short ? width-140 : mid;
  const qrY=height-qrWidth/2-(short ? 64 : 102);
  drawQR(ctx,options.shareUrl,qrWidth,qrX,qrY);
  ctx.fillStyle='#425039';
  centeredText(ctx,new URL(options.shareUrl).host,short ? 16 : 23,width*.65,mid,height-(short ? 60 : 85),1);
  return new Promise<Blob>((resolve,reject)=>{
    canvas.toBlob(blob=>blob ? resolve(blob) : reject(new Error('Das Bild konnte nicht exportiert werden.')),options.fileType,.94);
  });
}
