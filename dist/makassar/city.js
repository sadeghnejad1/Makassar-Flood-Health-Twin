// Local metric coordinates: east, elevation, south. Single merged city mesh.
export function city(host,D,R,B,select){
 const T=window.THREE;
 document.querySelector('#north').innerHTML='<span style="display:inline-block">↑</span> N';
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 const gl=document.createElement('canvas'),renderer=gl.getContext('webgl2')?new T.WebGLRenderer({canvas:gl,antialias:true}):null;
 host.append(gl,canvas);canvas.style.pointerEvents='none';
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,1,30000);
 scene.background=new T.Color(0xe1e4da);
 const img=document.createElement('canvas');img.width=3600;img.height=2880;
 const c=img.getContext('2d');c.scale(.6,.6);c.fillStyle='#ebe6d7';c.fillRect(0,0,6000,4800);
 const built=atob(D.built),land=atob(D.land);
 for(let k=0;k<32000;k++){
   c.fillStyle=!land.charCodeAt(k)?'#90b9bd':built.charCodeAt(k)<45?'#c1cfb1':built.charCodeAt(k)<80?'#d7d9c3':'#e7e3d5';
   c.fillRect(k%200*30,Math.floor(k/200)*30,30,30);
 }
 function poly(a,start=0){c.beginPath();for(let i=start;i<a.length;i+=2)c.lineTo(a[i],a[i+1]);c.closePath();c.fill();}
 c.fillStyle='#aac29b';B.green.forEach(a=>poly(a));c.fillStyle='#84b4bc';B.water.forEach(a=>poly(a));
 function road(ids,color,width){
   c.strokeStyle=color;c.lineWidth=width;c.beginPath();
   for(const i of ids){const [a,b]=R.links[i];c.moveTo(...R.points[a]);c.lineTo(...R.points[b]);}c.stroke();
 }
 const all=R.links.map((_,i)=>i),big=all.filter(i=>R.links[i][2]);
 road(all,'#c6c1b3',9);road(big,'#b6b09f',23);road(all,'#fffdf4',6);road(big,'#fffbf0',18);
 const pos=[],colors=[];
 const ground=(x,y)=>D.z[Math.min(159,Math.max(0,Math.floor(y/30)))][Math.min(199,Math.max(0,Math.floor(x/30)))];
 const roofs=['#ded5bf','#f6f2e7','#e7dbcd','#d7d6ca','#f1ede2','#ebdaca'];
 for(const a of B.ways){
   const h=a[0]||6,x=a[1],y=a[2],roof=roofs[x%roofs.length];
   c.save();c.translate(h*.55,h*.7);c.fillStyle='#46504555';poly(a,1);c.restore();
   c.fillStyle=roof;poly(a,1);
   if(!renderer)continue;
   const z=ground(x,y);
   const verts=[];
   for(let i=1;i<a.length;i+=2)verts.push(new T.Vector2(a[i],a[i+1]));
   const col=new T.Color(roof);
   function add(v,y,s){pos.push(v.x,y,v.y);colors.push(col.r*s,col.g*s,col.b*s);}
   for(const face of T.ShapeUtils.triangulateShape(verts,[]))for(const i of face)add(verts[i],z+h,1);
   verts.forEach((v,i)=>{
     const b=verts[(i+1)%verts.length],s=.41+.27*Math.abs((v.x-b.x)/(v.distanceTo(b)||1));
     add(v,z-4,s);add(b,z-4,s);add(b,z+h,s);add(b,z+h,s);add(v,z+h,s);add(v,z-4,s);
   });
 }
 const base=new T.CanvasTexture(img);base.colorSpace=T.SRGBColorSpace;base.anisotropy=4;
 const terrain=new T.PlaneGeometry(6000,4800,200,160);terrain.rotateX(-Math.PI/2);terrain.translate(3000,0,2400);
 const pt=terrain.attributes.position;
 for(let i=0;i<pt.count;i++)pt.setY(i,ground(pt.getX(i),pt.getZ(i)));
 const groundMesh=new T.Mesh(terrain,new T.MeshBasicMaterial({map:base}));scene.add(groundMesh);
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 const blocks=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));scene.add(blocks);
 pos.length=colors.length=0;
 const overlay=document.createElement('canvas');overlay.width=2400;overlay.height=1920;
 const oc=overlay.getContext('2d');oc.scale(.4,.4);

 // Each cell gets its own water level. Small surface variations only affect reflected light.
 const waterMat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
 vertexShader:`attribute float depth;varying float d;varying vec2 world;
 void main(){d=depth;world=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
 fragmentShader:`varying float d;varying vec2 world;
 void main(){
 vec3 base=d<.15?vec3(.30,.76,.83):d<.30?vec3(.08,.55,.72):vec3(.03,.32,.51);
 float u=world.x,v=world.y;
 float r=sin(v*2.6+sin(u*.36+v*.15)*1.6)+sin(v*3.9+u*.61+sin(v*.6))*0.7;
 float glint=smoothstep(1.28,1.7,r)*.22/(1.+length(fwidth(world)));
 gl_FragColor=vec4(base+glint+sin(u*.08+v*.13)*.026,d<.15?.7:.88);
 }`});
 const pond=new T.Mesh(new T.BufferGeometry(),waterMat);scene.add(pond);
 let lastWater;
 function surface(cells){
   if(cells===lastWater)return;
   lastWater=cells;
   const vertices=[],depths=[];
   for(let i=0;i<cells.length;i+=2){
     const k=cells[i],x=k%200*30,z=Math.floor(k/200)*30,d=cells[i+1]/1000;
     const level=ground(x,z)+d;
     for(const [a,b] of [[0,0],[0,30],[30,0],[30,0],[0,30],[30,30]]){
       vertices.push(x+a,Math.max(level,ground(x+a,z+b)+.02),z+b);depths.push(d);
     }
   }
   pond.geometry.dispose();pond.geometry=new T.BufferGeometry();
   pond.geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
   pond.geometry.setAttribute('depth',new T.Float32BufferAttribute(depths,1));
 }
 let width,height,zoom=1,angle=0,tilt=.54,x=3000,y=2400,frame,path,opts,active;
 function project([a,b],alt=0){
   const v=new T.Vector3(a,alt,b).project(cam);
   return [(1+v.x)*width/2,(1-v.y)*height/2];
 }
 function draw(){
   if(!frame||!width)return;
   const span=Math.min(5900,4100*width/height)/zoom;
   cam.left=-span/2;cam.right=span/2;cam.top=span*height/width/2;cam.bottom=-cam.top;
   cam.up.set(-Math.sin(angle),0,-Math.cos(angle));
   cam.position.set(x+Math.sin(angle)*Math.sin(tilt)*9500,Math.cos(tilt)*9500,y+Math.cos(angle)*Math.sin(tilt)*9500);
   cam.lookAt(x,0,y);cam.updateProjectionMatrix();cam.updateMatrixWorld();
   ctx.clearRect(0,0,width,height);
   if(renderer)renderer.render(scene,cam);
   else{
     const [a,b]=project([0,0]),[u,v]=project([6000,0]),[m,n]=project([0,4800]);
     ctx.save();ctx.transform((u-a)/6000,(v-b)/6000,(m-a)/4800,(n-b)/4800,a,b);
     for(const img0 of [img,overlay])ctx.drawImage(img0,0,0,6000,4800);
     ctx.restore();
   }
   function line(points,color,w,dash=[]){ctx.beginPath();for(const p of points)ctx.lineTo(...project(p));ctx.strokeStyle=color;ctx.lineWidth=w;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);}
   if(opts.roads){
     ctx.beginPath();for(const k of frame[8]){const [i,j]=R.links[k];ctx.moveTo(...project(R.points[i]));ctx.lineTo(...project(R.points[j]));}
     ctx.strokeStyle='#922328';ctx.lineWidth=1.6;ctx.stroke();
   }
   const dot=(p,r,color,border=1)=>{
     const [a,b]=project(p);
     ctx.beginPath();ctx.arc(a,b,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=border;ctx.stroke();
   };
   if(opts.loss)for(const i of frame[7])dot(D.orig[i],width<550?2.5:3.6,'#cf481c');
   if(path){line(path.path,'white',5);line(path.path,path.dry?'#923819':'#154536',3,path.dry?[6,4]:[]);}
   if(opts.hosp)for(const h of D.hosp){
     const p=h.slice(2,4),[a,b]=project(p);dot(p,9,'#124c41',1.6);ctx.fillStyle='#fff';ctx.fillRect(a-5,b-1.4,10,2.8);ctx.fillRect(a-1.4,b-5,2.8,10);
   }
   if(active>=0)dot(D.orig[active],6,'#161f26',2);
   const meters=span>3500?500:span>1400?200:span>600?100:20;
   if(width<600)ctx.translate(0,-76);
   ctx.fillStyle='#fffef9ec';ctx.fillRect(width-30-width*meters/span,height-44,width*meters/span+18,34);
   ctx.fillStyle='#19352e';ctx.font='12px monospace';ctx.textAlign='right';ctx.fillText(meters+' m',width-21,height-27);ctx.fillRect(width-21-width*meters/span,height-21,width*meters/span,2);
   if(width<600)ctx.translate(0,76);
   document.querySelector('#north span').style.transform='rotate('+(-angle)+'rad)';
 }
 function resize(){
   width=host.clientWidth;height=host.clientHeight;if(!width)return;
   const ratio=Math.min(2,devicePixelRatio);
   canvas.width=width*ratio;canvas.height=height*ratio;ctx.setTransform(ratio,0,0,ratio,0,0);
   renderer?.setPixelRatio(ratio);renderer?.setSize(width,height,false);draw();
 }
 new ResizeObserver(resize).observe(host);resize();
 let drag;
 function coords(e){
   const b=host.getBoundingClientRect(),ray=new T.Raycaster();
   ray.setFromCamera({x:2*(e.clientX-b.left)/width-1,y:1-2*(e.clientY-b.top)/height},cam);
   return ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),new T.Vector3());
 }
 host.onpointerdown=e=>{drag={p:coords(e),x:e.clientX,y:e.clientY};host.setPointerCapture(e.pointerId);};
 host.onpointermove=e=>{if(!drag)return;const p=coords(e);x=Math.max(0,Math.min(6000,x+drag.p.x-p.x));y=Math.max(0,Math.min(4800,y+drag.p.z-p.z));draw();};
 host.onpointercancel=()=>drag=null;
 host.onpointerup=e=>{
   if(drag&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6){
     const p=coords(e);let best=Infinity,index=-1;
     D.orig.forEach(([a,b],i)=>{const d=Math.hypot(p.x-a,p.z-b);if(d<best){best=d;index=i;}});
     if(best<200)select(index);else select(-1);
   }drag=null;
 };
 function scale(k){zoom=Math.min(42,Math.max(.74,zoom*k));draw();}
 host.onwheel=e=>{e.preventDefault();scale(e.deltaY<0?1.18:1/1.18);};
 const on=(id,fn)=>document.querySelector('#'+id).onclick=e=>{fn(e);draw();};
 on('north',()=>angle=0);on('plus',()=>scale(1.4));on('minus',()=>scale(1/1.4));on('rotate',()=>angle+=Math.PI/6);
 on('top',e=>{tilt=tilt?0:.54;e.target.textContent=tilt?'2D':'3D';});
 on('reset',()=>{angle=0;zoom=1;x=3000;y=2400;tilt=.54;document.querySelector('#top').textContent='2D';});
 return {webgl:!!renderer,focus(i){
   [x,y]=D.orig[i];angle=.47;tilt=1.03;zoom=width<600?9:16;
   document.querySelector('#top').textContent='2D';draw();
 },update(f,cells,flags,route,which){
   frame=f;opts=flags;path=route;active=which;blocks.visible=flags.buildings;
   oc.clearRect(0,0,6000,4800);
   if(flags.water)for(let i=0;i<cells.length;i+=2){
     const k=cells[i],d=cells[i+1];
     oc.fillStyle=d>=300?'#0b5787ed':d>=150?'#188ebcda':'#55c0d5b9';
     oc.fillRect(k%200*30,Math.floor(k/200)*30,30,30);
   }
   pond.visible=flags.water;surface(cells);draw();
 }};
}
