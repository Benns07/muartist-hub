let SERVICES=[], ARTISTS=[], session=null, token=null;
let sel={svc:null,artist:null,time:null};
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=n=>"₱"+Number(n||0).toLocaleString();
const toMins=t=>{const[h,m]=t.split(":").map(Number);return h*60+m};
const fmtT=t=>{const[h,m]=t.split(":").map(Number),ap=h>=12?"PM":"AM",hh=h>12?h-12:h===0?12:h;return `${hh}:${String(m).padStart(2,"0")} ${ap}`};
function api(path,opts={}){
  opts.headers=opts.headers||{};
  opts.headers["Content-Type"]="application/json";
  if(token) opts.headers.Authorization=`Bearer ${token}`;
  return fetch(path,opts).then(async r=>{
    const data=await r.json().catch(()=>null);
    if(!r.ok) throw new Error(data?.message||"Request failed");
    return data;
  });
}
function toast(i,m){$("ti").textContent=i;$("tm").textContent=m;$("toast").classList.add("on");setTimeout(()=>$("toast").classList.remove("on"),2600)}
function saveSession(data){session=data.user;token=data.token;localStorage.setItem("muah_user",JSON.stringify(session));localStorage.setItem("muah_token",token)}
function loadSession(){session=JSON.parse(localStorage.getItem("muah_user")||"null");token=localStorage.getItem("muah_token")||null}
function clearSession(){session=null;token=null;localStorage.removeItem("muah_user");localStorage.removeItem("muah_token")}
function renderNav(){
  const nav=$("nav");
  if(!session){
    nav.innerHTML=`<button class="nb on" onclick="go('home')" id="tab-home">Home</button><button class="auth-chip" onclick="openAuth()">Login / Register</button>`;
    return;
  }
  const dash=session.role==="client"?"client":session.role==="artist"?"artist":"admin";
  nav.innerHTML=`<button class="nb" onclick="go('home')" id="tab-home">Home</button><button class="nb" onclick="go('${dash}')" id="tab-${dash}">${session.role==='client'?'Appointment Page':session.role+' Dashboard'}</button><button class="auth-chip" onclick="logout()">${esc(session.name)} · Logout</button>`;
}
function canAccess(p){
  if(p==="home")return true;
  if(p==="book")return session?.role==="client";
  if(p==="client")return session?.role==="client";
  if(p==="artist")return session?.role==="artist";
  if(p==="admin")return session?.role==="admin";
  return true;
}
function go(p){
  if(!canAccess(p)){
    openAuth();
    toast("🔐",p==="book"?"Please register/login as Client first.":"Please login with the correct role.");
    return;
  }
  document.querySelectorAll(".page").forEach(x=>x.classList.remove("on"));
  $("page-"+p)?.classList.add("on");
  document.querySelectorAll(".nb").forEach(x=>x.classList.remove("on"));
  $("tab-"+p)?.classList.add("on");
  if(p==="home")renderLanding();
  if(p==="book")renderBook();
  if(p==="client")renderClientDashboard();
  if(p==="artist")renderArtistDashboard();
  if(p==="admin")renderAdminDashboard();
}
function openAuth(){ $("auth-err").textContent=""; $("auth-overlay").classList.add("on") }
function closeAuth(){ $("auth-overlay").classList.remove("on") }
function showRegister(){ closeAuth(); $("reg-err").textContent=""; $("register-overlay").classList.add("on") }
function closeRegister(){ $("register-overlay").classList.remove("on") }
function backToLogin(){ closeRegister(); openAuth() }
function forgotPassword(){ toast("🔐","Please contact the admin to reset your password.") }
async function registerClient(){
  const body={name:$("reg-name").value.trim(),email:$("reg-email").value.trim(),username:$("reg-user").value.trim(),password:$("reg-pass").value};
  if(!body.name||!body.email||!body.username||!body.password){$("reg-err").textContent="Please complete all fields.";return}
  try{await api("/api/auth/register",{method:"POST",body:JSON.stringify(body)});toast("✓","Client account created. Login now.");closeRegister();openAuth();$("login-user").value=body.username}
  catch(e){$("reg-err").textContent=e.message}
}
async function loginUser(){
  const username=$("login-user").value.trim(), password=$("login-pass").value;
  if(!username||!password){$("auth-err").textContent="Please enter username/email and password.";return}
  try{
    const data=await api("/api/auth/login",{method:"POST",body:JSON.stringify({username,password})});
    saveSession(data); closeAuth(); renderNav(); toast("✓",`Welcome, ${data.user.name}`);
    if(localStorage.getItem("muah_pending_booking") && data.user.role==="client"){
      applyPendingBooking();
    }else{
      go(data.user.role==="client"?"client":data.user.role==="artist"?"artist":"admin");
    }
  }catch(e){$("auth-err").textContent=e.message}
}
function logout(){clearSession();renderNav();toast("✓","Logged out");go("home")}
async function init(){
  loadSession();
  [SERVICES,ARTISTS]=await Promise.all([api("/api/services"),api("/api/artists")]);
  renderNav();renderLanding();renderBook();
  if(session) go(session.role==="client"?"client":session.role==="artist"?"artist":"admin");
}
function renderLanding(){
  $("artist-showcase").innerHTML=ARTISTS.map(a=>`<article class="artist-mini clickable-card" onclick="landingBookGate(null,'${a.id}')">
    <div class="mini-ava">${a.avatar}</div>
    <div class="mini-name">${esc(a.name)}</div>
    <div class="mini-role">${esc(a.role)}</div>
    <div class="mini-spec">Specializes in ${a.specs.map(id=>SERVICES.find(s=>s.id===id)?.name).filter(Boolean).slice(0,3).join(", ")}</div>
    <div class="mini-quote">“${esc(a.quote)}”</div>  </article>`).join("");

  $("offer-grid").innerHTML=SERVICES.slice(0,4).map(s=>`<article class="offer-card clickable-card" onclick="landingBookGate('${s.id}',null)">
    <span class="offer-tag">${s.icon} Offer</span>
    <div class="offer-title">${esc(s.name)}</div>
    <div class="offer-quote">${esc(s.desc)}</div>
    <div class="offer-price">${fmt(s.price)} · ${s.dur} min</div>  </article>`).join("");
}
function renderBook(){
  if(!$("svc-grid"))return;
  $("svc-grid").innerHTML=SERVICES.map(s=>`<div class="svc-card ${sel.svc===s.id?'on':''}" id="s-${s.id}" onclick="pickSvc('${s.id}')"><div class="svc-em">${s.icon}</div><div class="svc-name">${esc(s.name)}</div><div class="svc-desc">${esc(s.desc)}</div><div class="svc-foot"><span class="svc-price">${fmt(s.price)}</span> · ${s.dur} min</div></div>`).join("");
  $("artist-row").innerHTML=ARTISTS.map(a=>`<div class="artist-card ${sel.artist===a.id?'on':''}" id="a-${a.id}" onclick="pickArtist('${a.id}')"><div class="a-ava">${a.avatar}</div><div class="a-name">${esc(a.name)}</div><div class="a-role">${esc(a.role)}</div></div>`).join("");
  const today=new Date().toISOString().split("T")[0]; $("appt-date").value ||= today; $("appt-date").min=today;
}
function pickSvc(id){
  sel.svc=id;sel.time=null;
  document.querySelectorAll(".svc-card").forEach(x=>x.classList.remove("on"));$("s-"+id)?.classList.add("on");
  ARTISTS.forEach(a=>{const ok=a.specs.includes(id),el=$("a-"+a.id);el?.classList.toggle("dim",!ok);if(!ok&&sel.artist===a.id){sel.artist=null;el?.classList.remove("on")}})
  renderSlots();updateSummary();
}
function pickArtist(id){
  const a=ARTISTS.find(x=>x.id===id);
  if(sel.svc&&!a.specs.includes(sel.svc))return;
  sel.artist=id;sel.time=null;document.querySelectorAll(".artist-card").forEach(x=>x.classList.remove("on"));$("a-"+id)?.classList.add("on");renderSlots();updateSummary();
}
async function renderSlots(){
  const area=$("slots-area"),date=$("appt-date").value;
  if(!sel.svc||!sel.artist||!date){area.innerHTML='<div class="slots-hint">Select service, artist, and date first.</div>';return}
  const slots=await api(`/api/slots?artistId=${sel.artist}&svcId=${sel.svc}&date=${date}`);
  area.innerHTML=`<div class="time-grid">${slots.map(s=>`<div class="ts ${s.taken?'taken':''}" onclick="${s.taken?'':`selTime('${s.time}')`}">${fmtT(s.time)}</div>`).join("")}</div>`;
}
function selTime(t){sel.time=t;document.querySelectorAll(".ts").forEach(x=>x.classList.remove("on"));[...document.querySelectorAll(".ts")].find(x=>x.textContent===fmtT(t))?.classList.add("on");updateSummary()}
function updateSummary(){
  const svc=SERVICES.find(s=>s.id===sel.svc), art=ARTISTS.find(a=>a.id===sel.artist), date=$("appt-date").value;
  const rows=[]; if(svc)rows.push(["Service",svc.icon+" "+svc.name]); if(art)rows.push(["Artist",art.name]); if(date)rows.push(["Date",date]); if(sel.time)rows.push(["Time",fmtT(sel.time)]); if(svc)rows.push(["Duration",svc.dur+" min"]);
  $("sum-body").innerHTML=rows.length?rows.map(r=>`<div class="sb-row"><span class="sb-l">${r[0]}</span><span class="sb-v">${esc(r[1])}</span></div>`).join(""):'<div class="empty-sb">Your selections will appear here</div>';
  $("sum-total").textContent=svc?fmt(svc.price):"—";
}
async function bookNow(){
  if(session?.role!=="client"){openAuth();toast("🔐","Please register/login as Client first.");return}
  const body={name:$("cn").value.trim(),phone:$("cp").value.trim(),email:$("ce").value.trim(),event:$("ev").value.trim(),notes:$("nr").value.trim(),svcId:sel.svc,artistId:sel.artist,date:$("appt-date").value,start:sel.time};
  if(!body.svcId||!body.artistId||!body.date||!body.start||!body.name||!body.phone){toast("⚠️","Please complete booking details.");return}
  try{await api("/api/appointments",{method:"POST",body:JSON.stringify(body)});toast("💋","Booking confirmed!");["cn","cp","ce","ev","nr"].forEach(id=>$(id).value="");sel={svc:null,artist:null,time:null};renderBook();updateSummary();$("slots-area").innerHTML='<div class="slots-hint">Select service, artist, and date first.</div>'}
  catch(e){toast("⚠️",e.message)}
}
function svc(id){return SERVICES.find(s=>s.id===id)||{}}
function art(id){return ARTISTS.find(a=>a.id===id)||{}}
function badge(status){return `<span class="badge ${status}">${status}</span>`}
async function renderClientDashboard(){
  $("client-name").textContent=`Welcome, ${session.name}`;
  const appts=await api("/api/client/appointments");

  $("client-stats").innerHTML=[
    ["Receipts",appts.length],
    ["Confirmed",appts.filter(a=>a.status==="confirmed").length],
    ["Completed",appts.filter(a=>a.status==="completed").length],
    ["Cancelled",appts.filter(a=>a.status==="cancelled").length]
  ].map(x=>`<div class="stat"><div class="stat-lb">${x[0]}</div><div class="stat-vl">${x[1]}</div></div>`).join("");

  const area=$("client-receipts");
  if(!area)return;

  if(!appts.length){
    area.innerHTML=`<div class="empty-receipt">No booking receipt yet.<br><br><button class="landing-book-btn" onclick="go('book')">Book Your First Appointment</button></div>`;
    return;
  }

  area.innerHTML=appts.map(a=>{
    const service=svc(a.svcId), artist=art(a.artistId);
    return `<article class="receipt-card">
      <div class="receipt-paper">

        <div class="receipt-brand">
          <h3>MUArtist Hub</h3>
          <p>Official Booking Receipt</p>
        </div>

        <div class="receipt-top">
          <div>
            <div class="receipt-id">Booking ID</div>
            <div class="receipt-title">#${esc(a.id)}</div>
          </div>
          <span class="receipt-status ${a.status}">${esc(a.status)}</span>
        </div>

        <div class="receipt-row"><span>Client Name</span><span>${esc(a.name)}</span></div>
        <div class="receipt-row"><span>Service</span><span>${service.icon||"💄"} ${esc(service.name||"Service")}</span></div>
        <div class="receipt-row"><span>Assigned Artist</span><span>${artist.avatar||""} ${esc(artist.name||"—")}</span></div>
        <div class="receipt-row"><span>Occasion</span><span>${esc(a.event||"—")}</span></div>
        <div class="receipt-row"><span>Appointment Date</span><span>${esc(a.date)}</span></div>
        <div class="receipt-row"><span>Schedule</span><span>${fmtT(a.start)} - ${fmtT(a.end)}</span></div>
        <div class="receipt-row"><span>Duration</span><span>${service.dur||0} min</span></div>

        <div class="receipt-total">
          <span>Total Fee</span>
          <span>${fmt(service.price||0)}</span>
        </div>

        <div class="receipt-footer">
          Please present this booking receipt during your appointment schedule.<br>
          Thank you for choosing MUArtist Hub.
        </div>

      </div>

      <div class="receipt-actions">
        <button class="editbook-btn" onclick="editBook('${a.svcId}','${a.artistId}')">Edit Book</button>
        <button class="print-receipt-btn" onclick="printReceipt('${a.id}')">Print Receipt</button>
      </div>
    </article>`;
  }).join("");
}
async function renderArtistDashboard(){
  const data=await api("/api/artist/dashboard"), a=data.artist;
  $("artist-name").textContent=`Welcome, ${a.name}`;$("artist-role").textContent=a.role;$("artist-ava").textContent=a.avatar;
  $("artist-stats").innerHTML=[["Assigned",data.stats.total],["Completed",data.stats.completed],["Gross",fmt(data.stats.gross)],["Your Earn",fmt(data.stats.earnings)]].map(x=>`<div class="stat"><div class="stat-lb">${x[0]}</div><div class="stat-vl">${x[1]}</div></div>`).join("");
  $("artist-tbody").innerHTML=data.appointments.length?data.appointments.map(ap=>`<tr><td>${esc(ap.name)}<br><small>${esc(ap.phone)}</small></td><td>${svc(ap.svcId).icon} ${svc(ap.svcId).name}</td><td>${esc(ap.event||"—")}</td><td>${ap.date}<br><small>${fmtT(ap.start)}</small></td><td>${fmt(svc(ap.svcId).price)}</td><td>${badge(ap.status)}</td><td>${ap.status==="confirmed"?`<button class="act" onclick="updateStatus('${ap.id}','completed','artist')">Complete</button>`:"—"}</td></tr>`).join(""):`<tr><td colspan="7">No assigned appointments.</td></tr>`;
}
let adminData=null;
async function renderAdminDashboard(){
  adminData=await api("/api/admin/dashboard");
  $("admin-stats").innerHTML=[["Total",adminData.stats.totalAppointments],["Confirmed",adminData.stats.confirmed],["Completed",adminData.stats.completed],["Gross",fmt(adminData.stats.gross)]].map(x=>`<div class="stat"><div class="stat-lb">${x[0]}</div><div class="stat-vl">${x[1]}</div></div>`).join("");
  renderAdminAppointments();renderAdminSchedule();renderAdminArtists();renderRevenue();
}
function renderAdminAppointments(){
  const appts=adminData.appointments;
  $("admin-tbody").innerHTML=appts.length?appts.map(a=>`<tr><td>${esc(a.name)}<br><small>${esc(a.phone)}</small></td><td>${svc(a.svcId).icon} ${svc(a.svcId).name}</td><td>${art(a.artistId).avatar} ${art(a.artistId).name}</td><td>${esc(a.event||"—")}</td><td>${a.date}<br><small>${fmtT(a.start)}</small></td><td>${fmt(svc(a.svcId).price)}</td><td>${badge(a.status)}</td><td>${a.status==="confirmed"?`<button class="act" onclick="updateStatus('${a.id}','completed','admin')">Done</button>`:""} <button class="act" onclick="deleteAppt('${a.id}')">Delete</button></td></tr>`).join(""):`<tr><td colspan="8">No appointments.</td></tr>`;
}
function renderAdminSchedule(){
  const appts=[...adminData.appointments].sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
  $("schedule-list").innerHTML=appts.map(a=>`<div class="schedule-card"><div><strong>${a.date} · ${fmtT(a.start)}</strong><br>${esc(a.name)} — ${svc(a.svcId).name}</div><div>${art(a.artistId).avatar} ${art(a.artistId).name}<br>${badge(a.status)}</div></div>`).join("")||"No schedule yet.";
}
function renderAdminArtists(){
  $("admin-artists-list").innerHTML=adminData.artists.map(x=>`<div class="ar-row"><strong>${x.artist.avatar} ${x.artist.name}</strong><br>Jobs: ${x.jobs} · Gross: ${fmt(x.gross)} · Artist Earn: ${fmt(x.earnings)} · Studio: ${fmt(x.studio)}</div>`).join("");
}
function renderRevenue(){
  const studio=adminData.artists.reduce((s,a)=>s+a.studio,0), artists=adminData.artists.reduce((s,a)=>s+a.earnings,0);
  $("revenue-box").innerHTML=`<strong>Total Gross:</strong> ${fmt(adminData.stats.gross)}<br><strong>Artist Commissions:</strong> ${fmt(artists)}<br><strong>Studio Share:</strong> ${fmt(studio)}`;
}
function adminSection(name){document.querySelectorAll(".admin-section").forEach(s=>s.classList.add("hidden"));$("admin-"+name).classList.remove("hidden")}
async function updateStatus(id,status,role){try{await api(`/api/appointments/${id}/status`,{method:"PATCH",body:JSON.stringify({status})});toast("✓","Status updated");role==="artist"?renderArtistDashboard():renderAdminDashboard()}catch(e){toast("⚠️",e.message)}}
async function deleteAppt(id){if(!confirm("Delete this appointment?"))return;try{await api(`/api/appointments/${id}`,{method:"DELETE"});toast("🗑️","Appointment deleted");renderAdminDashboard()}catch(e){toast("⚠️",e.message)}}
init().catch(e=>toast("⚠️",e.message));

function rebook(svcId,artistId){
  sel={svc:svcId,artist:artistId,time:null};
  go("book");
  setTimeout(()=>{
    renderBook();
    pickSvc(svcId);
    pickArtist(artistId);
    updateSummary();
    toast("↻","Re-book details loaded. Please choose a new date and time.");
  },80);
}


function editBook(svcId,artistId){
  sel={svc:svcId,artist:artistId,time:null};
  go("book");
  setTimeout(()=>{
    renderBook();
    pickSvc(svcId);
    pickArtist(artistId);
    updateSummary();
    toast("✏️","Booking loaded. You can now edit your booking details.");
  },100);
}

function printReceipt(id){
  const cards=[...document.querySelectorAll('.receipt-card')];
  const card=cards.find(c=>c.innerHTML.includes(id));
  if(!card)return window.print();

  const w=window.open('','','width=900,height=900');
  w.document.write(`
    <html>
    <head>
      <title>MUArtist Hub Receipt</title>
      <style>
        body{
          font-family:Arial,sans-serif;
          background:#f5f5f5;
          padding:30px;
        }
        .receipt{
          max-width:520px;
          margin:auto;
          background:#fff;
          border:2px solid #111;
          border-radius:16px;
          padding:24px;
        }
        .receipt h1{
          text-align:center;
          margin-bottom:5px;
        }
        .sub{
          text-align:center;
          color:#666;
          margin-bottom:20px;
          font-size:12px;
          letter-spacing:2px;
          text-transform:uppercase;
        }
        .row{
          display:flex;
          justify-content:space-between;
          padding:10px 0;
          border-bottom:1px dashed #ccc;
        }</style>
    </head>
    <body>
      <div class="receipt">${card.querySelector('.receipt-paper').innerHTML}</div>
      <script>window.print()</script>
    </body>
    </html>
  `);
  w.document.close();
}


function landingBookGate(svcId=null, artistId=null){
  if(session?.role !== "client"){
    localStorage.setItem("muah_pending_booking", JSON.stringify({svcId,artistId}));
    openAuth();
    toast("🔐","Please login or create a client account before booking.");
    return;
  }

  sel={svc:svcId,artist:artistId,time:null};
  go("book");

  setTimeout(()=>{
    renderBook();
    if(svcId) pickSvc(svcId);
    if(artistId) pickArtist(artistId);
    updateSummary();
    toast("💋","Booking page opened. Complete your appointment details.");
  },100);
}

function applyPendingBooking(){
  const raw=localStorage.getItem("muah_pending_booking");
  if(!raw || session?.role !== "client") return;

  localStorage.removeItem("muah_pending_booking");

  try{
    const pending=JSON.parse(raw);
    sel={svc:pending.svcId||null,artist:pending.artistId||null,time:null};
    go("book");

    setTimeout(()=>{
      renderBook();
      if(pending.svcId) pickSvc(pending.svcId);
      if(pending.artistId) pickArtist(pending.artistId);
      updateSummary();
      toast("💋","You are logged in. Continue your booking.");
    },100);
  }catch(e){}
}
