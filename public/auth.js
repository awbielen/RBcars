const API_BASE = location.port && location.port !== '3000' ? 'http://localhost:3000' : '';
const apiUrl = path => API_BASE + path;
const msg=document.getElementById('msg');
async function api(path,data){const r=await fetch(apiUrl(path),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const text=await r.text();let j={};try{j=text?JSON.parse(text):{};}catch{j={error:text||'Błąd połączenia z serwerem'};}if(!r.ok)throw new Error(j.error||'Błąd');return j;}
function values(form){return Object.fromEntries(new FormData(form).entries());}
async function enter(path,form){try{const j=await api(path,values(form));localStorage.setItem('token',j.token);location.href='dashboard.html';}catch(e){msg.textContent=e.message;}}
document.getElementById('loginForm').addEventListener('submit',e=>{e.preventDefault();enter('/api/login',e.target);});
document.getElementById('registerForm').addEventListener('submit',e=>{e.preventDefault();enter('/api/register',e.target);});
document.getElementById('forgotForm').addEventListener('submit',async e=>{e.preventDefault();try{const j=await api('/api/forgot-password',values(e.target));msg.textContent=j.message;}catch(err){msg.textContent=err.message;}});
