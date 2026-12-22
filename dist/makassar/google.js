import {script,vector,globe} from './render.js';
const scene={center:{lat:-5.1340747,lng:119.4390095},zoom:14,height:4400};
const pausedUntil=new Map();
export async function api(mode){
 if(Date.now()<(pausedUntil.get(mode)||0))throw Error('limit');
 const res=await fetch('/api/makassar?mode='+mode,{
   method:'POST',headers:{'X-Field-Map':'1'},signal:AbortSignal.timeout(9000)
 });
 if(res.status===429){
   pausedUntil.set(mode,Date.now()+15*60*1000);
   throw Error('limit');
 }
 if(!res.ok)throw Error('unavailable');
 const data=await res.json();
 if(mode!=='conditions'&&!data.key)throw Error('unavailable');
 return data;
}
export function providers(host,D,R,onError){
 let vectorView,tiles,active,activeMode,config,controller,revision=0,seq=0;
 const [nw,ne,sw,se]=D.corners;
 function point(x,y){
   const a=x/6000,b=y/4800;
   return [0,1].map(k=>(nw[k]*(1-a)+ne[k]*a)*(1-b)+(sw[k]*(1-a)+se[k]*a)*b);
 }
 const grouped=['#55c0d5','#188ebc','#0b5787','#164a3c','#c44118','#93231c','#3d392e'].map((color,i)=>({color,opacity:i<3?.64:.95}));
 function cancel(){revision++;seq++;active=null;host.hidden=true;vectorView?.traffic(false);tiles?.visible(false);}
 function fail(reason){cancel();controller?.abort();tiles=null;vectorView?.destroy();vectorView=null;host.replaceChildren();onError(reason);}
 window.gm_authFailure=fail;
 async function open(mode){
   cancel();if(mode==='city')return;
   const rev=revision;
   const request=async()=>{
    // Never reuse a traffic authorization to start a new 3D session or vice versa.
    if(mode==='traffic'?!vectorView:!tiles)config=await api(mode);
    if(rev!==revision)return;
    host.hidden=false;
    let div=host.querySelector('.'+mode);
    if(!div){div=document.createElement('div');div.className=mode;div.style.cssText='position:absolute;inset:0';host.append(div);}
    for(const el of host.children)el.hidden=el!==div;
    if(mode==='traffic'){
      await script('https://maps.googleapis.com/maps/api/js?'+new URLSearchParams({key:config.key,v:'quarterly',auth_referrer_policy:'origin'}));
      if(rev!==revision)return;
      vectorView??=vector(div,scene,config,()=>{},fail);
      await vectorView.ready;
      if(rev!==revision)return;
      vectorView.traffic(true);active=vectorView;
    }else{
      if(!tiles){
        controller=new AbortController();
        const c=controller;
        const tileView=await globe(div,scene,config,()=>{},()=>{if(!c.signal.aborted)fail();},scene.center,c.signal);
        await tileView.ready;
        if(rev!==revision){c.abort();return;}
        tiles=tileView;
      }
      tiles.visible(true);active=tiles;
    }
    activeMode=mode;
   };
   const timer=setTimeout(()=>{if(rev===revision)fail();},30000);
   try{await request();}catch(e){if(rev===revision)fail(e.message);}finally{clearTimeout(timer);}
 }
 // Convert adjacent pixels to geographic runs. Polygon color represents depth, not building inundation.
 async function update(f,cells,flags,route){
   if(!active)return;
   const view=active,ticket=++seq;
   const lists=grouped.map(()=>[]);
   const add=(i,type,coordinates)=>lists[i].push({type:'Feature',geometry:{type,coordinates},properties:{}});
   const bin=d=>d>=300?2:d>=150?1:0;
   if(flags.water)for(let i=0;i<cells.length;i+=2){
     const k=cells[i],index=bin(cells[i+1]),x=k%200*30,y=Math.floor(k/200)*30;
     while(i+2<cells.length&&cells[i+2]===cells[i]+1&&cells[i+2]%200!==0&&bin(cells[i+3])===index)i+=2;
     const end=(cells[i]%200+1)*30;
     add(index,'Polygon',[[point(x,y),point(x,y+30),point(end,y+30),point(end,y),point(x,y)]]);
   }
   if(flags.hosp)D.hosp.forEach(h=>add(3,'Point',point(h[2],h[3])));
   if(flags.loss)f[7].forEach(i=>add(4,'Point',point(...D.orig[i])));
   if(flags.roads)f[8].forEach(i=>add(5,'LineString',R.links[i].slice(0,2).map(k=>point(...R.points[k]))));
   if(route&&!route.dry)add(6,'LineString',route.path.map(p=>point(...p)));
   try{
    await Promise.all(lists.map((features,i)=>view.replace(grouped[i],{type:'FeatureCollection',features},()=>seq===ticket)));
   }catch{if(seq===ticket)fail();}
 }
 return {open,update,cancel,get mode(){return active?activeMode:'city';}};
}
