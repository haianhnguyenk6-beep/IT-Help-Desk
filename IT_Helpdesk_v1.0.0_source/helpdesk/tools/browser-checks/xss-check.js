// Kiểm tra XSS: tiêu đề ticket chứa mã HTML/script phải hiện dạng chữ. Chạy khi server ở cổng 3459 với database mới.
const { chromium } = require('playwright');
const B='http://localhost:3459';
(async()=>{
  const r=await fetch(B+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'an.nguyen@helpdesk.local',password:'Helpdesk@123'})});
  const t=(await r.json()).token; const fd=new FormData(); fd.append('title','<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>'); fd.append('category','Mạng'); fd.append('priority','Low'); fd.append('description','<b>bold?</b>');
  const c=await (await fetch(B+'/api/tickets',{method:'POST',headers:{Authorization:'Bearer '+t},body:fd})).json();
  const b=await chromium.launch(); const p=await b.newPage(); let dialog=false; p.on('dialog',d=>{dialog=true;d.dismiss();});
  for (const [email,hash] of [['an.nguyen@helpdesk.local','#mine'],['agent.khanh@helpdesk.local','#queue'],['lead.dung@helpdesk.local','#ticket/'+c.ticket.id]]) {
    await p.goto(B+'/#'); await p.evaluate(()=>localStorage.clear()); await p.reload();
    await p.fill('#login-email',email); await p.fill('#login-password','Helpdesk@123'); await p.click('#login-submit'); await p.waitForTimeout(600);
    await p.goto(B+'/'+hash); await p.waitForTimeout(800);
    const x=await p.evaluate(()=>window.__xss||0); const imgs=await p.$$eval('img',a=>a.length); const txt=(await p.textContent('body')).includes('<img src=x');
    console.log(email, hash, 'xss flag', x, 'img elements', imgs, 'title shown as text', txt);
  }
  console.log('dialog', dialog); await b.close();
})();
