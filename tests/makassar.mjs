import {network} from "../dist/makassar/network.js";
import {readFileSync} from "node:fs";
const load=n=>JSON.parse(readFileSync(new URL("../dist/makassar/assets/"+n+".json",import.meta.url)));
const data=load("model"),solve=network(data,load("roads"));
let frames=0;
for(const s of data.sc)for(const f of s.frames){
 const {lengths}=solve(f[8]);
 const lost=lengths.flatMap((d,i)=>d>1500?[i]:[]);
 if(JSON.stringify(lost)!==JSON.stringify(f[7])||lost.length!==f[5])throw Error(s.name+' '+f[0]+' '+lost.length+' '+f[5]);
 frames++;
}
console.log(frames,"frames matched across",data.orig.length,"origins");
