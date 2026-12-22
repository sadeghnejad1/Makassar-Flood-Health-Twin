// Only the referrer-restricted browser credential is ever sent to a client.
import {reserve} from "../../sanjose/limits.js";
const site="https://mikegeoai.com";
const products=new Map([["traffic","city"],["tiles","photo3d"],["conditions","weather"]]);
const json=(data,status=200)=>Response.json(data,{status,headers:{
  "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",
  "Cross-Origin-Resource-Policy":"same-origin"
}});
export async function onRequestPost({request,env}){
  const url=new URL(request.url);
  if(url.origin!==site||request.headers.get("Origin")!==site||
     request.headers.get("X-Field-Map")!=="1"||request.headers.get("Sec-Fetch-Site")!=="same-origin")
    return json({},403);
  const mode=url.searchParams.get("mode");
  const browser=env.MAKASSAR_BROWSER_KEY,weather=env.MAKASSAR_WEATHER_KEY;
  const sku=products.get(mode);
  if(!sku || url.search!=="?mode="+mode)return json({},400);
  if(env.GOOGLE_PAUSED==="1" || !env.TWIN_USAGE || !env.BUDGET_SALT ||
     browser===weather || !(mode==="conditions"?weather:browser))return json({},503);
  // Do not issue a key or contact Google without a successful atomic reservation.
  try{
    if(!await reserve(env.TWIN_USAGE,sku,request,undefined,env.BUDGET_SALT))
      return json({error:"limit"},429);
  }catch{return json({},503);}
  if(mode!=="conditions")return json({key:browser});
  let stage="transport",timer;
  try{
    // The global daily/monthly and per-client counters replace the per-edge marker.
    const controller=new AbortController();
    timer=setTimeout(()=>controller.abort(),7000);
    const response=await fetch("https://weather.googleapis.com/v1/currentConditions:lookup?location.latitude=-5.1340747&location.longitude=119.4390095&unitsSystem=METRIC",{
      headers:{"X-Goog-Api-Key":weather,"Content-Type":"application/json"},signal:controller.signal,redirect:"manual"
    });
    if(response.status===429)return json({},429);
    if(!response.ok)return json({error:"provider",status:response.status},502);
    stage="weather-data";
    const data=await response.json();
    if(!Number.isFinite(data.temperature?.degrees)||!Number.isFinite(Date.parse(data.currentTime)))return json({error:stage},502);
    return json({temperature:data.temperature.degrees,weatherTime:data.currentTime});
  }catch{return json({error:stage},503);}
  finally{if(timer!==undefined)clearTimeout(timer);}
}
