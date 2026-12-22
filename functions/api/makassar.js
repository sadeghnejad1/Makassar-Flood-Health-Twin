// Only the referrer-restricted browser credential is ever sent to a client.
const site="https://mikegeoai.com";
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
  if(mode==="config")return browser&&browser!==weather?json({key:browser}):json({},503);
  if(mode!=="conditions"||url.search!=="?mode=conditions")return json({},400);
  if(!weather||browser===weather)return json({error:"configuration"},503);
  let stage="throttle",timer;
  try{
    // Per-edge throttle markers contain no Google data, keys, addresses or client identifiers.
    const marker=new Request(site+"/_makassar-weather-window");
    const edge=globalThis.caches?.default;
    if(edge&&await edge.match(marker))return json({},429);
    if(edge)await edge.put(marker,new Response("1",{headers:{"Cache-Control":"public, max-age=10"}}));
    stage="transport";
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
