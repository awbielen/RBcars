const API_BASE = location.port && location.port !== '3000' ? 'http://localhost:3000' : '';
const apiUrl = path => API_BASE + path;
const msg=document.getElementById('msg');
document.getElementById('resetForm').addEventListener('submit',async e=>{e.preventDefault();const token=new URLSearchParams(location.search).get('token');const password=e.target.password.value;const r=await fetch(apiUrl('/api/reset-password'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,password})});const j=await r.json();msg.textContent=r.ok?'Hasło zmienione. Możesz się zalogować.':(j.error||'Błąd');if(r.ok)setTimeout(()=>location.href='auth.html',1200);});
