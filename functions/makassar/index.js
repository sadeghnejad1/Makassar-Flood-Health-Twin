// Scope provider permissions to the Makassar document. Other pages retain their own CSP.
export async function onRequestGet({next}){
 const result=await next();
 if(!result.headers.get("Content-Type")?.includes("text/html"))return result;
 const headers=new Headers(result.headers);
 headers.set("Content-Security-Policy",[
   "default-src 'self'", "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'",
   "script-src 'self' 'unsafe-eval' blob: https://maps.googleapis.com https://maps.gstatic.com https://static.cloudflareinsights.com",
   "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
   "font-src 'self' https://fonts.gstatic.com", "worker-src 'self' blob:",
   "img-src 'self' data: blob: https://*.googleapis.com https://*.google.com https://*.gstatic.com https://*.googleusercontent.com",
   "connect-src 'self' data: blob: https://*.googleapis.com https://*.gstatic.com https://*.google.com https://api.open-meteo.com",
   "frame-src https://*.google.com", "upgrade-insecure-requests"
 ].join("; "));
 headers.set("Referrer-Policy","strict-origin-when-cross-origin");
 headers.set("X-Frame-Options","DENY");
 headers.set("X-Content-Type-Options","nosniff");
 headers.set("Permissions-Policy","camera=(), microphone=(), geolocation=(), payment=()");
 headers.set("Cache-Control","no-cache");
 return new Response(result.body,{status:result.status,headers});
}
