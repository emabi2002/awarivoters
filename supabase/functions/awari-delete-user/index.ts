const root=Deno.env.get('SUPABASE_URL')!;
const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const origins=['https://awarivoters.netlify.app','https://appassets.androidplatform.net'];
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||'';
 const headers={'Access-Control-Allow-Origin':origins.includes(origin)?origin:origins[0],
 'Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store','Vary':'Origin'};
 const reply=(status:number,message:string)=>Response.json({message},{status,headers});
 if(req.method==='OPTIONS')return new Response('ok',{headers});
 if(req.method!=='POST')return reply(405,'POST required');
 const authorization=req.headers.get('authorization')||'';
 if(!authorization.startsWith('Bearer '))return reply(401,'Sign in first.');
 try{
   const user=await fetch(root+'/auth/v1/user',{headers:{apikey:key,authorization}});
   if(!user.ok)return reply(401,'Sign in again.');
   const {id}=await user.json();
   const permitted=await fetch(root+'/rest/v1/awari_staff?select=user_id&role=eq.admin&active=eq.true&user_id=eq.'+encodeURIComponent(id),{headers:{apikey:key,authorization}});
   if(!permitted.ok || (await permitted.json())[0]?.user_id!==id)return reply(403,'Administrator required.');
   const {uid,email}=await req.json();
   if(typeof uid!=='string'||uid===id||!uid.match(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/))return reply(400,'Choose another login.');
   const roster=await fetch(root+'/rest/v1/rpc/awari_users_scoped',{method:'POST',headers:{apikey:key,authorization,'Content-Type':'application/json'},body:'{}'});
   if(!roster.ok)return reply(403,'Administrator required.');
   const target=(await roster.json()).find((r:{uid:string})=>r.uid===uid);
   if(!target||!email||target.email!==email||target.enabled!==false)return reply(409,'Refresh accounts and disable the login before deleting.');
   const result=await fetch(root+'/auth/v1/admin/users/'+uid,{method:'DELETE',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({should_soft_delete:true})});
   if(!result.ok)return reply(409,'Unable to delete this login. Refresh accounts and check its status.');
   return reply(200,'Login deleted.');
 }catch{return reply(400,'Unable to process deletion.');}
});
