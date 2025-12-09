const $ = id => document.getElementById(id);
const code = $('code'), scan = $('scan'), lane = $('lane'), result = $('result');
const manualArea = $('manualArea'), manual = $('manual'), mverify = $('mverify');
const logs = document.querySelector('#logs');

function show(html, good=true){ result.innerHTML=html; result.style.color=good?'#007c00':'#d70015'; }

async function loadLogs(){
  try{
    const r = await fetch('/api/security/logs');
    const list = await r.json();
    logs.innerHTML = list.length===0 ? '<tr><td colspan="6" style="padding:50px;color:#888;">No records</td></tr>' : '';
    list.forEach(l => {
      logs.innerHTML += `<tr><td>${l.time}</td><td><strong>${l.passengerName}</strong></td><td>${l.lane}</td><td>${l.officerId}</td><td>${l.method}</td><td><span class="status-badge ${l.result==='verified'?'OPEN':'RETURNED'}">${l.result}</span></td></tr>`;
    });
  }catch(e){}
}

scan.onclick = async () => {
  const c = code.value.trim(), l = lane.value;
  if(!c) return show('請輸入登機牌編號', false);
  try{
    const r = await fetch('/api/scan', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({boardingPassCode:c,lane:l})});
    const d = await r.json();
    if(d.success && d.verified){
      show(`Verified: ${d.passenger.name} (Flight ${d.passenger.flight})`, true);
      code.value=''; manualArea.style.display='none';
    }else{
      show(`${d.message}（請手動驗證）`, false);
      manualArea.style.display='block'; manual.focus();
    }
    loadLogs();
  }catch(e){show('Network error',false);}
};

mverify.onclick = async () => {
  const m = manual.value.trim(), c = code.value.trim()||null, l = lane.value;
  if(!m) return show('請輸入護照或姓名', false);
  const r = await fetch('/api/manual', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({boardingPassCode:c,lane:l,manualIdInfo:m})});
  const d = await r.json();
  if(d.success){
    show(`Manual verification successful: ${d.passenger.name}`, true);
    code.value=''; manual.value=''; manualArea.style.display='none';
  }else show(d.message||'Verification failed', false);
  loadLogs();
};

code.focus();
code.addEventListener('keydown', e=>e.key==='Enter'&&scan.click());
manual.addEventListener('keydown', e=>e.key==='Enter'&&mverify.click());
loadLogs(); setInterval(loadLogs,8000);