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
   const {email,password}=await req.json();
   if(typeof email!=='string'||typeof password!=='string'||email.length>254||password.length<12||new TextEncoder().encode(password).length>72)return reply(400,'Check email and password length.');
   const created=await fetch(root+'/auth/v1/admin/users',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({email:email.trim(),password,email_confirm:true})});
   if(!created.ok)return reply(400,'Creation failed. Check the email, password policy and existing accounts.');
   return reply(201,'Account created. Assign a group to enable access.');
 }catch{return reply(500,'Account creation unavailable. Refresh the list before retrying.');}
});