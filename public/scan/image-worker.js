importScripts('engine.js?v=3.7.2-pdf310-speed1');
async function renderJPEG({blob,filter,tuning}){
 const image=await createImageBitmap(blob);
 const w=image.width,h=image.height;
 let canvas;
 try{
  if(!w||!h||Math.max(w,h)>3200)throw Error('Use scaled canvas');
  canvas=new OffscreenCanvas(w,h);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0);
  image.close();
  const pixels=ctx.getImageData(0,0,w,h).data;
  const out=ScanEngine.filterWithTuning(pixels,w,h,filter,tuning);
  ctx.putImageData(new ImageData(out,w,h),0,0);
  const result=await canvas.convertToBlob({type:'image/jpeg',quality:.95});
  if(!result.size||result.type!=='image/jpeg')throw Error('JPEG unavailable');
  return {blob:result,w,h};
 }finally{image.close();if(canvas)canvas.width=canvas.height=1;}
}
self.onmessage=async e=>{
 if(e.data.op==='renderJPEG'){
  const id=e.data.id;
  try{postMessage({id,result:await renderJPEG(e.data)});}
  catch(err){postMessage({id,error:err.message});}
  return;
 }
const {id,op,data,w,h,points,filter,tuning}=e.data;try{let result;if(op==='detect'){result={...ScanEngine.detectDocumentFromRGBA(data,w,h),hash:ScanEngine.computePerceptualHash(data,w,h),signature:ScanEngine.frameSignature(data,w,h)};}else if(op==='filter'){result=ScanEngine.filterWithTuning(data,w,h,filter,tuning);}else if(op==='deskew'){result=ScanEngine.estimateDeskew(data,w,h);}else if(op==='warp'){const q=points.map(([x,y])=>({x,y}));const d=(a,b)=>Math.hypot((a.x-b.x)*w,(a.y-b.y)*h);let W=Math.max(2,Math.round(Math.max(d(q[0],q[1]),d(q[3],q[2])))),H=Math.max(2,Math.round(Math.max(d(q[0],q[3]),d(q[1],q[2]))));const s=Math.min(1,3200/Math.max(W,H));W=Math.max(2,Math.round(W*s));H=Math.max(2,Math.round(H*s));result={w:W,h:H,data:ScanEngine.warpPerspectiveRGBA(data,w,h,W,H,q,0)};}else throw Error('Unknown operation');const transfer=result instanceof Uint8ClampedArray?[result.buffer]:result.data?[result.data.buffer]:[];postMessage({id,result},transfer)}catch(e){postMessage({id,error:e.message})}};
