import {network} from './network.js';
import {city} from './city.js';
import {providers,api} from './google.js?v=limits1';
const $=id=>document.getElementById(id);
const message=s=>$('info').textContent=s;
const load=async name=>(await fetch('assets/'+name+'.json')).json();
async function start(){
 const [D,R,B]=await Promise.all(['model','roads','city'].map(load));
 const solve=network(D,R),dry=solve([]),scenario=() =>D.sc[$('scenario').selectedIndex];
 let frame,paths,cells,selected=-1,timer,queued;
 const local=city($('local'),D,R,B,choose);
 const ext=providers($('external'),D,R,reason=>{
    $('mode').value='city';localView();
    message('');
    $('mapnote').textContent=(reason==='limit'?'Usage limit reached. ':'Google layer unavailable. ')+
      'Local map active · building heights estimated';
 });
 const layers=['water','hosp','loss','roads','buildings'];
 function localView(){
    $('local').hidden=false;document.querySelector('.nav').hidden=false;
    $('buildings').disabled=false;$('play').disabled=false;
    $('mapnote').textContent=local.webgl?'OSM footprints · heights mostly estimated · drag to pan':'2D fallback · WebGL unavailable';
 }
 localView();
 $('mode').onchange=async()=>{
    stop();message('');const mode=$('mode').value;
    if(mode==='city'){ext.cancel();localView();return;}
    $('mode').disabled=true;message('Loading Google layer…');
    try{
      await ext.open(mode);
      if(ext.mode==='city')return;
      $('local').hidden=true;document.querySelector('.nav').hidden=true;
      $('buildings').disabled=true;$('play').disabled=true;
      $('mapnote').textContent=mode==='tiles'?'Google 3D · modeled depth · building detail varies':'Current traffic · historical flood scenario · routes exclude traffic';
      message('');paint();
    }finally{$('mode').disabled=false;}
 };
 for(let i=0;i<D.orig.length;i++)$('origin').add(new Option('Sample '+String(i+1).padStart(4,'0'),i));
 $('origin').add(new Option('Select on map or choose here',-1),0);
 $('origin').value=-1;
 function choose(i){
   selected=i;$('origin').value=i;message(i<0?'Choose a point closer to a sampled neighborhood.':'');paint();
 }
 $('origin').onchange=()=>choose(+$('origin').value);
 $('district').onclick=()=>{
   stop();ext.cancel();$('mode').value='city';localView();
   const i=selected>=0?selected:(frame[7].includes(712)?712:frame[7][0]??712);
   choose(i);local.focus(i);$('map').scrollIntoView({block:'center'});
 };
 function paint(){
   const flags=Object.fromEntries(layers.map(k=>[k,$(k).checked]));
   let route;
   const box=$('route');box.replaceChildren();
   if(selected>=0){
     const base=dry.route(selected),now=paths.route(selected);
     route=now||{...base,dry:true};
     const text=document.createElement('strong');
     text.textContent=now?now.name:'No route within 1.5 km';
     box.append(text,document.createElement('br'),'Dry: '+base.distance+' m · Scenario: '+(now?now.distance+' m':'over limit or disconnected'));
     if(!now)box.append(document.createElement('br'),ext.mode==='city'?'Dashed line shows the dry route.':'Dry destination: '+base.name);
   }else box.textContent='Select a sample to compare its shortest route before and during the storm.';
   $('district').textContent=selected<0?'Inspect a neighborhood ↗':'Zoom to sample '+(selected+1)+' ↗';
   local.update(frame,cells,flags,route,selected);
   clearTimeout(queued);
   if(ext.mode!=='city')queued=setTimeout(()=>ext.update(frame,cells,flags,route),140);
 }
 for(const id of layers)$(id).onchange=paint;
 function plot(s){
   const ctx=$('series').getContext('2d');ctx.clearRect(0,0,1100,62);ctx.fillStyle='#91b7c2';
   D.rain.forEach((r,i)=>ctx.fillRect(i*1100/96,61-r*s.m*1.65,8,r*s.m*1.65));
   ctx.beginPath();s.frames.forEach(f=>ctx.lineTo(f[0]*1100/96,60-55*f[2]/1080909));
   ctx.lineWidth=3;ctx.strokeStyle='#175649';ctx.stroke();
   ctx.fillStyle='#ac431c';ctx.fillRect(frame[0]*1100/96-1,0,3,62);
 }
 function update(){
   const s=scenario();frame=s.frames[+$('time').value];paths=solve(frame[8]);
   cells=new Uint16Array(Uint8Array.from(atob(frame[6]),v=>v.charCodeAt(0)).buffer);
   const t=new Date(Date.UTC(2023,1,12)+frame[0]*3600000);
   $('clock').textContent=t.getUTCDate()+' Feb 2023 · '+t.toISOString().slice(11,16)+' WITA';
   $('lost').textContent=frame[5];document.querySelector('.track div').style.width=100*frame[5]/D.orig.length+'%';
   $('area').textContent=frame[3].toFixed(3)+' km²';$('km').textContent=frame[4].toFixed(1)+' km';
   $('rain').textContent=(s.m===1?'115.1':'172.65')+' mm rain · '+s.c+' mm/h drainage';
   plot(s);paint();
 }
 function stop(){clearInterval(timer);timer=null;$('play').textContent='▶ Play';}
 $('time').oninput=()=>{stop();update();};
 $('play').onclick=()=>{
   if(timer){stop();return;}
   if(+$('time').value>=scenario().frames.length-1)$('time').value=0;
   $('play').textContent='Ⅱ Pause';
   timer=setInterval(()=>{$('time').stepUp();update();if(+$('time').value>=scenario().frames.length-1)stop();},550);
 };
 function peak(){stop();$('time').max=scenario().frames.length-1;$('time').value=scenario().pk;update();}
 $('scenario').onchange=peak;$('peak').onclick=peak;peak();message('');
 const dialog=document.querySelector('dialog');
 function report(html){stop();dialog.querySelector('article').innerHTML=html;dialog.showModal();}
 $('compare').onclick=()=>report('<h2>At peak storage</h2><table><tr><th>Scenario</th><th>≥15 cm km²</th><th>Road km</th><th>Lost</th></tr>'+D.sc.map((s,i)=>{
    const f=s.frames[s.pk];return '<tr><td>'+$('scenario').options[i].text+'</td><td>'+f[3].toFixed(3)+'</td><td>'+f[4].toFixed(1)+'</td><td>'+f[5]+'</td></tr>';
 }).join('')+'</table><p>Each row uses its own peak. Under heavier rain, raising the modeled drainage rate from 1.5 to 5 mm/h reduces lost access from 174 sample points to 31. These counts represent locations, not people.</p>');
 $('methods').onclick=()=>report(`<h2>Reading the map</h2>
 <p>6 × 4.8 km in Makassar, Indonesia. February 12–16, 2023, local time (UTC+8). Blue bars show hourly rain and the green line shows stored water. ERA5 via Open-Meteo, followed by 25 assumed dry hours. Heavier rainfall uses 1.5× the original. Current weather and traffic never drive this simulation.</p>
 <p>EPA SWMM 5.2.4, 80 independent zones. Ponding is allocated by elevation in 30 m cells with permanent water excluded. Depth starts at 5 cm. Blue shading shows modeled depth on the ground, not water on roofs. No surveyed drains, tides, river flow, interzone transfer or observed calibration.</p>
 <p>Orange points lose a modeled route of at most 1.5 km to any of 20 mapped hospital candidates. The graph includes paths. Red links cross at least 15 cm of modeled water, excluding tagged bridges. Routes use the nearest sample, distance to the network and undirected network length to a snapped hospital node. No emergency travel times, patient counts, facility capacity or real closures are inferred.</p>
 <p>City view: ${B.ways.length.toLocaleString('en-US')} mapped building outlines. ${B.tagged} have a height or floor count (3.2 m per floor). Other buildings are displayed at 6 m. Google imagery availability varies. The risk overlay is independent of building geometry.</p>
 <p>© OpenStreetMap contributors, ODbL via Geofabrik. Buildings ${B.date.slice(0,10)}, network December 2026. ESA WorldCover 2021, Copernicus DEM GLO-30, modified Copernicus Climate Change Service information. <a href="https://github.com/sadeghnejad1/Makassar-Flood-Health-Twin">Methods and licenses</a> · <a href="assets/three-license.txt">Three.js</a>.</p>`);
}
let nextRefresh=0;
$('weather').onclick=async()=>{
 if(Date.now()<nextRefresh)return;
 const box=$('forecast');$('weather').disabled=true;
 try{
  const data=await api('conditions');
  if(!Number.isFinite(data.temperature))throw Error();
  box.textContent=data.temperature+' °C · '+new Date(data.weatherTime).toLocaleString('en-GB',{timeZone:'Asia/Makassar'})+' WITA. Source: Includes weather data from Google.';
 }catch{
  try{
   const r=await fetch('https://api.open-meteo.com/v1/forecast?latitude=-5.13407&longitude=119.43901&current=temperature_2m,precipitation&timezone=Asia%2FMakassar',{signal:AbortSignal.timeout(8000)});
   const {current:c}=await r.json();
   if(!Number.isFinite(c.temperature_2m)||!Number.isFinite(c.precipitation))throw Error();
   box.innerHTML='<a href="https://open-meteo.com/">Open-Meteo</a> · ';
   box.append(c.temperature_2m+' °C · '+c.precipitation+' mm / '+c.interval/60+' min · '+c.time.replace('T',' ')+' WITA');
  }catch{box.textContent='Current weather unavailable';}
 }finally{
   const button=$('weather');
   const delay=box.textContent==='Current weather unavailable'?30000:300000;
   nextRefresh=Date.now()+delay;
   button.textContent=delay===30000?'Retry in 30s':'Current weather';
   button.title='Refresh available at '+new Date(nextRefresh).toLocaleTimeString();
   setTimeout(()=>{button.disabled=false;button.title='';button.textContent='↻  Current weather';},delay);
 }
};
start().catch(e=>{console.error(e);message('Unable to open the city data. Reload to retry.');});
