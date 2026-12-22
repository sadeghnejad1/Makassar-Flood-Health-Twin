const scripts=new Map();
export function script(src) {
  if (!scripts.has(src)) scripts.set(src,new Promise((resolve,reject)=>{
    const el=document.createElement("script");
    el.onload=resolve;
    el.onerror=()=>reject(Error("Script unavailable"));
    el.src=src;
    document.head.append(el);
  }));
  return scripts.get(src).catch(error=>{scripts.delete(src);throw error;});
}
export async function json(url,options={}) {
  const r=await fetch(url,{signal:AbortSignal.timeout(10000),...options});
  if (!r.ok) throw Error("Data unavailable");
  return r.json();
}
const motion=()=>!matchMedia("(prefers-reduced-motion: reduce)").matches;
export function vector(host,scene,config,onMove,onFailure) {
  const g=google.maps;
  const map=new g.Map(host,{
    ...(config.mapId?{mapId:config.mapId}:{}),center:scene.center,zoom:scene.zoom,renderingType:g.RenderingType.VECTOR,
    tiltInteractionEnabled:true,headingInteractionEnabled:true,clickableIcons:false,
    ...(!config.mapId?{styles:[{featureType:"poi",stylers:[{visibility:"off"}]}]}:{}),streetViewControl:false,mapTypeControl:false,fullscreenControl:false,gestureHandling:"cooperative"
  });
  const traffic=new g.TrafficLayer();
  const layers=new Map();
  let frame;
  const position=()=>({...map.getCenter().toJSON(),tilt:map.getTilt()||0,heading:map.getHeading()||0});
  map.addListener("bounds_changed",()=>onMove(position()));
  for(const e of ["tilt_changed","heading_changed"]) map.addListener(e,()=>onMove(position()));
  const ready=new Promise(resolve=>g.event.addListenerOnce(map,"tilesloaded",()=>{
    if(map.getRenderingType()!==g.RenderingType.VECTOR) onFailure();
    else resolve();
  }));
  return {ready,position,
    base:mode=>map.setMapTypeId(mode==="satellite"?"satellite":"roadmap"),
    traffic:enabled=>traffic.setMap(enabled?map:null),
    fly({lat,lng,tilt=0,heading=0}) {
      cancelAnimationFrame(frame);
      const from=position(),start=performance.now();
      const mix=(a,b,t)=>a+(b-a)*t;
      function tick(now) {
        const p=motion()?Math.min(1,Math.max(0,(now-start)/900)):1;
        const t=p*p*(3-2*p);
        map.moveCamera({center:{lat:mix(from.lat,lat,t),lng:mix(from.lng,lng,t)},
          heading:mix(from.heading,heading,t),tilt:mix(from.tilt,tilt,t),zoom:scene.zoom});
        if(p<1) frame=requestAnimationFrame(tick);
      }
      frame=requestAnimationFrame(tick);
    },
    async replace(l,data,valid) {
      if(!valid())return;
      const prev=layers.get(l);
      if(prev){prev.setMap(null);layers.delete(l);}
      if(!data.features.length)return;
      const layer=new g.Data();
      layer.addGeoJson(data);
      layer.setStyle({fillColor:l.color,strokeColor:l.color,fillOpacity:l.opacity,strokeWeight:l.opacity<.9?0:2,clickable:false,
        icon:{path:g.SymbolPath.CIRCLE,scale:l.color==="#164a3c"?7:3,fillColor:l.color,fillOpacity:1,strokeColor:"#fff",strokeWeight:1}});
      layers.set(l,layer);layer.setMap(map);
    },
    async layer(l,data,visible) {
      if (!layers.has(l)) {
        if (l.bounds) {
          await imageReady(l.url);
          layers.set(l,new g.GroundOverlay(l.url,data,{opacity:l.opacity??.6,clickable:false}));
        } else {
          const layer=new g.Data();
          layer.addGeoJson(data);
          layer.setStyle({strokeColor:l.color,fillColor:l.color,strokeWeight:2,fillOpacity:l.opacity??.48,clickable:false});
          layers.set(l,layer);
        }
      }
      layers.get(l).setMap(visible?map:null);
    },
    destroy(){
      cancelAnimationFrame(frame);
      traffic.setMap(null);
      layers.forEach(l=>l.setMap(null));
      g.event.clearInstanceListeners(map);
      host.replaceChildren();
    }
  };
}
async function imageReady(url){
  const img=new Image();
  img.src=url;
  await img.decode();
}

export async function globe(host,scene,config,onMove,onFailure,initial,signal) {
  window.CESIUM_BASE_URL="/fieldmap/cesium/";
  if(!document.querySelector("link[data-cesium]")){
    const css=document.createElement("link");
    css.rel="stylesheet";css.href=window.CESIUM_BASE_URL+"Widgets/widgets.css";
    css.dataset.cesium="";document.head.append(css);
  }
  await script(window.CESIUM_BASE_URL+"Cesium.js");
  signal.throwIfAborted();
  const C=window.Cesium;
  const viewer=new C.Viewer(host,{baseLayer:false,globe:false,geocoder:false,baseLayerPicker:false,
    homeButton:false,sceneModePicker:false,animation:false,timeline:false,fullscreenButton:false,
    navigationHelpButton:false,selectionIndicator:false,infoBox:false,requestRenderMode:true,
    maximumRenderTimeChange:Infinity,msaaSamples:1});
  signal.addEventListener("abort",()=>{if(!viewer.isDestroyed()) viewer.destroy();},{once:true});
  viewer.scene.renderError.addEventListener(()=>queueMicrotask(onFailure));
  const camera=viewer.camera;
  const rad=C.Math.toRadians,deg=C.Math.toDegrees;
  const position=()=>{
    const screen=viewer.scene.canvas;
    const point=camera.pickEllipsoid(new C.Cartesian2(screen.clientWidth/2,screen.clientHeight/2));
    const p=point?C.Cartographic.fromCartesian(point):camera.positionCartographic;
    return {lat:deg(p.latitude),lng:deg(p.longitude),heading:deg(camera.heading),tilt:90+deg(camera.pitch)};
  };
  function fly({lat,lng,heading=0,tilt=45},duration=motion()?1.4:0) {
    const target=C.Cartesian3.fromDegrees(lng,lat,scene.surface??0);
    camera.flyToBoundingSphere(new C.BoundingSphere(target,1),{
      duration,offset:new C.HeadingPitchRange(rad(heading),rad(tilt-90),scene.height)
    });
  }
  const tiles=await C.Cesium3DTileset.fromUrl("https://tile.googleapis.com/v1/3dtiles/root.json?key="+encodeURIComponent(config.key),
    {showCreditsOnScreen:true,maximumScreenSpaceError:matchMedia("(max-width:700px)").matches?24:12});
  if(signal.aborted){tiles.destroy();signal.throwIfAborted();}
  viewer.scene.primitives.add(tiles);
  camera.percentageChanged=.001;
  camera.changed.addEventListener(()=>onMove(position()));
  let failures=0;
  tiles.tileFailed.addEventListener(e=>{
    if (/401|403|429/.test(e.message)||++failures>=4) queueMicrotask(onFailure);
  });
  const ready=new Promise(resolve=>tiles.tileVisible.addEventListener(()=>resolve()));
  fly({...initial,tilt:45},0);
  const layers=new Map();
  return {ready,position,fly,visible:enabled=>{
    viewer.useDefaultRenderLoop=enabled;
    if(enabled){viewer.resize();viewer.scene.requestRender();}
  },async replace(l,data,valid){
    const color=C.Color.fromCssColorString(l.color);
    const source=data.features.length?await C.GeoJsonDataSource.load(data,{
      fill:color.withAlpha(l.opacity),stroke:color,strokeWidth:l.opacity<.9?0:2,
      clampToGround:true,markerColor:color,markerSize:l.color==="#164a3c"?24:12
    }):null;
    if(signal.aborted||!valid())return;
    if(layers.has(l)){viewer.dataSources.remove(layers.get(l),true);layers.delete(l);}
    if(source)layers.set(l,await viewer.dataSources.add(source));
    viewer.scene.requestRender();
  },async layer(l,data,visible){
    if(!layers.has(l)){
      if(l.bounds){
        const {west,south,east,north}=data;
        const provider=await C.SingleTileImageryProvider.fromUrl(l.url,{rectangle:C.Rectangle.fromDegrees(west,south,east,north)});
        signal.throwIfAborted();
        const overlay=tiles.imageryLayers.addImageryProvider(provider);
        overlay.alpha=l.opacity??.6;
        layers.set(l,overlay);
      }else{
        const color=C.Color.fromCssColorString(l.color);
        const source=await C.GeoJsonDataSource.load(data,{stroke:color,fill:color.withAlpha(l.opacity??.48),
          clampToGround:true,markerColor:color});
        signal.throwIfAborted();
        layers.set(l,await viewer.dataSources.add(source));
      }
    }
    layers.get(l).show=visible;
    viewer.scene.requestRender();
  }};
}
