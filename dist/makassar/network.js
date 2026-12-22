// Reverse multi-source shortest paths. Match the original undirected graph and cutoff.
export function network(data,graph) {
 const {points,links,origin,hospital}=graph;
 const adj=points.map(()=>[]);
 links.forEach(([a,b],i)=>{
   const d=Math.max(.1,Math.hypot(points[a][0]-points[b][0],points[a][1]-points[b][1]));
   adj[a].push([b,d,i]);adj[b].push([a,d,i]);
 });
 const offset=origin.map((n,i)=>Math.hypot(points[n][0]-data.orig[i][0],points[n][1]-data.orig[i][1]));
 return function solve(closed){
   const blocked=new Set(closed),prev=new Int32Array(points.length).fill(-1),dist=new Float64Array(points.length).fill(Infinity);
   let queue=hospital.slice();
   for(const n of queue)dist[n]=0;
   const queued=new Uint8Array(points.length);
   for(let i=0;i<queue.length;i++){
     const a=queue[i];queued[a]=0;
     for(const [b,d,k] of adj[a]){
       const next=dist[a]+d;
       if(next>1500||dist[b]<=next||blocked.has(k))continue;
       dist[b]=next;prev[b]=a;
       if(!queued[b]){queue.push(b);queued[b]=1;}
     }
   }
   const lengths=origin.map((n,i)=>dist[n]+offset[i]);
   return {lengths,route(i){
     if(lengths[i]>1500)return null;
     let n=origin[i];const path=[data.orig[i],points[n]];
     while(prev[n]!==-1){n=prev[n];path.push(points[n]);}
     return {name:data.hosp[hospital.indexOf(n)][0],path,distance:Math.round(lengths[i])};
   }};
 };
}
