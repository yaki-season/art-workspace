// 검수용 원화 시트에서 조각을 읽고 게임 좌표에 배치한다. 릴리스 승격은 별개다.
// node assemble.mjs <app 루트>  (Node 24, sharp)
import sharp from 'sharp';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
const app = resolve(process.argv[2]);
const { SPECIALS } = await import(pathToFileURL(resolve(app,'src/config/specials.js')));
const folder = import.meta.dirname;
const dest = resolve(folder,'sprites');
mkdirSync(dest,{recursive:true});
const clear = {r:0,g:0,b:0,alpha:0};
const surface = (width,height) => sharp({create:{width,height,channels:4,background:clear}});
const png = img => img.png({compressionLevel:9}).toBuffer();
const fit = (sprite,width,height) => png(sharp(sprite).resize(width,height,{fit:'fill',kernel:'mks2021'}));
const place = (input,x,y) => ({input,left:Math.round(x),top:Math.round(y)});
const layers = (width,height,stack) => png(surface(width,height).composite(stack));
const sources = {},files = {};
const hash = file => createHash('sha256').update(file).digest('hex');
async function save(id,img) {
 const name=id+'-r1-b1.png';
 const {width,height,channels}=await sharp(img).metadata();
 if(channels!==4)throw Error(name);
 files[name]={width,height,sha256:hash(img)};
 writeFileSync(resolve(dest,name),img);
}
function source(id,filename) {
 const raw=readFileSync(filename);
 sources[id]=hash(raw);
 return raw;
}
// 알파 경계에서 시트 한 칸의 유효 영역만 읽는다. 조각의 외곽선과 명암은 원화에서 가져온다.
async function sheet(name,cols,rows) {
 const f=source(name,resolve(folder,'source/'+name+'.png'));
 const {data,info:{width:w,height:h}}=await sharp(f).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const cells=[];
 for(let k=0;k<rows*cols;k++){
  const col=k%cols,row=Math.floor(k/cols);
  // 염통과 시소 옆의 목살 원화가 칸 경계를 넘는 경우를 피한다.
  const inset=cols===4 && k===6 ? 18 : 0;
  const lo=Math.round(col*w/cols)+inset,hi=Math.round((col+1)*w/cols)-inset;
  const start=Math.round(row*h/rows),end=Math.round((row+1)*h/rows);
  let x=hi,y=end,r=lo,b=start;
  for(let j=start;j<end;j++)for(let i=lo;i<hi;i++){
   if(data[(j*w+i)*4+3]<140)continue;
   x=Math.min(i,x);r=Math.max(i,r);y=Math.min(y,j);b=Math.max(b,j);
  }
  if(r<=x||b<=y)throw Error(name+' '+k);
  // 셀 밖에서 넘어온 투명 여백의 색 데이터는 텍스처 필터링에 남기지 않는다.
  const {data:cell,info}=await sharp(f).extract({left:x,top:y,width:r-x+1,height:b-y+1}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  for(let q=3;q<cell.length;q+=4)if(cell[q]<34)cell.fill(0,q-3,q+1);
  cells.push(await png(sharp(cell,{raw:info})));
 }
 return cells;
}
const keys=['pepper','cartilage','breast','gizzard','liver','tender','heart','mince','wing','neck','tail','shiso','onion','eggplant','okra','tomato'];
const classic=await sheet('classic',5,2), whole=await sheet('whole',5,2);
const condiments=await sheet('toppings',3,2),glaze=await sheet('tare',2,2);
const powders=['와사비','시치미','명란','유자후추','흑후추'];
const states=['raw','cooking','proper','overcooked','burnt'];
const cells=[];
for (const [j,name] of ['mise','sizzle','binchotan','over','burnt'].entries()){
 const sprites=await sheet(name,4,4);
 cells.push({...Object.fromEntries(keys.map((key,i)=>[key,sprites[i]])),chicken:classic[j],leek:classic[j+5]});
}
// 대나무의 촉과 손잡이, 검은 접시는 기존 모모와 공용 접시 원본에 맞춘다.
const base=source('momo',resolve(app,'public/assets/campaign/d2/spr-momo-grill-raw-r1-b1.png'));
const clip=async (left,top,width,height)=>png(sharp(base).extract({left,top,width,height}));
const tip=await clip(0,0,109,89),end=await clip(0,385,109,109);
const stick=await layers(109,494,[place(tip,0,0),place(await fit(await clip(0,391,109,88),109,296),0,89),place(end,0,385)]);
const plate=source('plate',resolve(app,'public/assets/core/customer/pr-serving-plate-r2-b1.png'));
const plateSkin=await fit(await png(sharp(plate).extract({left:232,top:310,width:1208,height:360})),516,163);
const foodBox={
 shishito:[[78,61],[82,60],[77,63],[80,59],[79,63]],
 yagen:[[71,62],[74,60],[73,64],[76,60],[72,62]],
 sunagimo:[[88,69],[87,71],[89,72],[86,68]],
 reba_negi:[[79,64],[74,50],[83,65],[75,51],[78,65]],
 sasami_wasabi:[[83,73],[85,74],[82,73],[84,74]],
 hatsu:[[69,78],[70,80],[68,78],[70,79]],
 tsukune:[[95,264]],tebasaki_garlic:[[98,262]],
 seseri:[[84,73],[85,74],[87,72],[84,75]],
 bonjiri:[[96,88],[94,89],[95,88]],
 mune_mentai:[[70,67],[71,64],[69,65],[72,63],[71,65]],
 tori_yasai:[[71,65],[75,63],[77,64],[79,62],[61,63]],
};
async function stack(item,stage,tare=false,count=item.recipe.length) {
 const row=foodBox[item.id],gap=item.id==='reba_negi'?2:5;
 const len=row.reduce((n,[,h])=>n+h,0)-(row.length-1)*gap;
 let bottom=238+len/2;
 const parts=[place(stick,0,0)];
 for(let i=0;i<count;i++){
  const [width,height]=row[i],key=item.recipe[i];
  const x=Math.round(54-width/2)+(row.length===1?0:[0,1,-1,0,1][i]),y=Math.round(bottom-height);
  let sprite=key==='wing'?whole[stage+5]:key==='mince'?whole[stage]:cells[stage][key];
  if(i%2===1&&!['leek','chicken','pepper','wing','mince'].includes(key))sprite=await png(sharp(sprite).flop());
  const chunk=await fit(sprite,width,height);
  parts.push(place(chunk,x,y));
  if(tare){
   const gloss=[];
   for(let j=0;j<(key==='mince'?4:1);j++){
    const w=Math.round(width*.8),h=key==='mince'?35:Math.round(height*.41);
    gloss.push(place(await fit(glaze[(i+j)%4],w,h),width*.1,key==='mince'?22+j*56:height*.26));
   }
   const mask=await layers(width,height,gloss);
   const glazed=await png(sharp(mask).composite([{input:chunk,blend:'dest-in'}]));
   parts.push(place(glazed,x,y));
  }
  bottom=bottom-height+gap;
 }
 return layers(109,494,parts);
}
async function served(item,img,quantity){
 const food=await fit(await png(sharp(img).rotate(90)),350,77);
 const stack=[place(plateSkin,172,252)];
 for(const center of quantity===1?[335]:[300,355]){
  stack.push(place(food,200,center-38));
  if(item.finish){
   const index=powders.indexOf(item.finish);
   const [w,h,n]=[[21,16,4],[35,27,4],[29,19,5],[23,17,3],[35,25,4]][index];
   const garnish=await fit(condiments[index],w,h);
   for(let i=0;i<n;i++)stack.push(place(garnish,380+(i-(n-1)/2)*(n===5?41:47)-w/2,center-6-h/2+(i%2?2:-2)));
  }
 }
 return layers(1000,600,stack);
}
for (const item of Object.values(SPECIALS)){
 const prefix='spr-'+item.id;
 for(let n=0;n<item.recipe.length;n++)await save(prefix+'-assembly-progress-'+n,await stack(item,0,false,n));
 for (const tare of item.seasoning==='salt'?[false]:[false,true]){
  const sauce=tare?'-tare':'';
  for(const [s,key] of states.entries()){
   const img=await stack(item,s,tare);
   await save(prefix+'-grill-'+key+sauce,img);
   if(s===0&&!tare){
    const thumb=await fit(img,58,264);
    const icon=await png(sharp(thumb).rotate(36,{background:clear}));
    await save('order-icon-'+item.id,await layers(256,256,[{input:icon,gravity:'center'}]));
   }
   if(s===2)for(const q of [1,2])await save('pr-'+item.id+'-served-'+q+sauce,await served(item,img,q));
  }
 }
}
// 2열 재료함과 폭이 좁은 5열 재료함은 같은 원화 조각을 각 칸에 담는다.
for(const [key,cut] of Object.entries(cells[0])){
 const single=['wing','mince'].includes(key);
 const stack=[];
 const {width,height}=await sharp(cut).metadata();
 const factor=Math.min(1.4,Math.max(.66,height/width));
 if(single){
  const w=Math.min(214,Math.round(142/factor)),h=Math.min(142,Math.round(w*factor));
  stack.push(place(await fit(cut,w,h),(240-w)/2,(158-h)/2));
 }else{
  for(let j=0;j<8;j++){
   const wide=[75,73,76,82,80,73,72,72][j];
   const h=Math.min(Math.round(wide*factor),73);
   const piece=await fit(cut,wide,h);
   const tile=await png(sharp(piece).rotate([-9,8,-7,13,-7,-4,7,-6][j],{background:clear}));
   const dims=await sharp(tile).metadata();
   const x=[46,118,192,80,156,45,118,191][j],y=[43,41,45,78,76,114,115,113][j];
   stack.push(place(tile,x-dims.width/2,y-dims.height/2));
  }
 }
 await save('bin-'+key,await layers(240,158,stack));
 if(SPECIALS.tori_yasai.recipe.includes(key)){
  const parts=[];
  for(let i=0;i<3;i++){
   const img=await fit(cut,84,Math.min(77,Math.round(87*factor)));
   const tile=await png(sharp(img).rotate([7,-8,6][i],{background:clear}));
   const {width:w,height:h}=await sharp(tile).metadata();
   parts.push(place(tile,(100-w)/2,[47,99,153][i]-h/2));
  }
  await save('bin-'+key+'-slim',await layers(100,200,parts));
 }
}
writeFileSync(resolve(folder,'index.json'),JSON.stringify({sources,files},null,2)+'\n');
console.log(Object.keys(files).length,'PNG');
