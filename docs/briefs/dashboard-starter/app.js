const bookings = [
  {ref:"WA-2026-0248",name:"John Smith",email:"john.smith@email.com",tour:"Nakupenda Sandbank",date:"28 Nov 2026",total:180,paid:180,status:"Confirmed"},
  {ref:"WA-2026-0247",name:"Maria Rossi",email:"maria.rossi@email.com",tour:"Mnemba Dolphin Tour",date:"29 Nov 2026",total:140,paid:0,status:"Awaiting Payment"},
  {ref:"WA-2026-0246",name:"David Brown",email:"david.brown@email.com",tour:"Mikumi Safari",date:"02 Dec 2026",total:865,paid:300,status:"Partially Paid"},
  {ref:"WA-2026-0245",name:"Sarah Johnson",email:"sarah.j@email.com",tour:"Stone Town & Spice Farm",date:"03 Dec 2026",total:95,paid:95,status:"Confirmed"},
  {ref:"WA-2026-0244",name:"Luca Bianchi",email:"luca.b@email.com",tour:"Airport Transfer",date:"04 Dec 2026",total:35,paid:35,status:"Completed"},
  {ref:"WA-2026-0243",name:"Amina Hassan",email:"amina.h@email.com",tour:"Safari Blue",date:"05 Dec 2026",total:220,paid:0,status:"New Inquiry"},
  {ref:"WA-2026-0242",name:"Peter Wilson",email:"peter.w@email.com",tour:"Prison Island",date:"06 Dec 2026",total:75,paid:75,status:"Confirmed"}
];

const rows = document.getElementById("bookingRows");
const money = n => "$" + Number(n).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const slug = s => s.toLowerCase().replaceAll(" ","-");
function renderBookings(){
  const q=(document.getElementById("bookingSearch")?.value||"").toLowerCase();
  const status=document.getElementById("statusFilter")?.value||"";
  const filtered=bookings.filter(b=>(!status||b.status===status)&&[b.ref,b.name,b.email,b.tour].join(" ").toLowerCase().includes(q));
  rows.innerHTML=filtered.map(b=>`<tr>
    <td><span class="ref">${b.ref}</span></td>
    <td class="customer-cell"><strong>${escapeHtml(b.name)}</strong><small>${escapeHtml(b.email)}</small></td>
    <td>${escapeHtml(b.tour)}</td><td>${escapeHtml(b.date)}</td>
    <td class="money">${money(b.total)}</td><td><span class="money">${money(b.paid)}</span><small style="display:block;color:#9aa5ad;margin-top:3px">${b.total-b.paid>0?money(b.total-b.paid)+" due":"Fully paid"}</small></td>
    <td><span class="status ${slug(b.status)}">${b.status}</span></td><td><button class="row-action" title="View booking" onclick="viewBooking('${b.ref}')">···</button></td>
  </tr>`).join("") || `<tr><td colspan="8" style="text-align:center;padding:28px;color:#8997a0">No matching bookings found.</td></tr>`;
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
window.viewBooking = ref => {const b=bookings.find(x=>x.ref===ref); if(b) alert(`Booking: ${b.ref}\\nCustomer: ${b.name}\\nTour: ${b.tour}\\nTravel date: ${b.date}\\nTotal: ${money(b.total)}\\nPaid: ${money(b.paid)}\\nBalance: ${money(b.total-b.paid)}\\nStatus: ${b.status}\\n\\nDeveloper: replace this demo with a real booking details page.`);};
document.getElementById("bookingSearch").addEventListener("input",renderBookings);
document.getElementById("statusFilter").addEventListener("change",renderBookings);
renderBookings();

const modal=document.getElementById("bookingModal");
function openModal(){modal.classList.remove("hidden")}
function closeModal(){modal.classList.add("hidden")}
document.getElementById("newBookingBtn").addEventListener("click",openModal);
document.getElementById("closeModal").addEventListener("click",closeModal);
document.getElementById("cancelModal").addEventListener("click",closeModal);
modal.addEventListener("click",e=>{if(e.target===modal)closeModal()});
document.getElementById("bookingForm").addEventListener("submit",e=>{
  e.preventDefault(); const d=new FormData(e.target);
  const next=String(249+bookings.length-7).padStart(4,"0");
  bookings.unshift({ref:"WA-2026-"+next,name:d.get("customer"),email:d.get("email")||"Not provided",tour:d.get("tour"),date:d.get("date"),total:Number(d.get("amount")),paid:0,status:d.get("status")});
  renderBookings();e.target.reset();closeModal();alert("Demo booking added. In production, save this record through the secure backend API.");
});

const pageInfo={
 dashboard:["Dashboard","Business overview and recent activity."],
 bookings:["Bookings","Review inquiries, manage reservations and update booking progress."],
 payments:["Payments","Track transactions, deposits, outstanding balances and refunds."],
 customers:["Customers (CRM)","Customer profiles, contact history and previous reservations."],
 tours:["Tours & Activities","Manage products, prices, availability and group capacity."],
 calendar:["Calendar & Availability","View tour schedules, departure dates and capacity."],
 reports:["Reports & Analytics","Review revenue, booking trends and operational performance."],
 staff:["Staff Management","Manage staff accounts, roles and access permissions."],
 notifications:["Notifications","Booking, payment and system alerts."],
 settings:["Settings","Configure website, payment providers and business preferences."]
};
function navigate(page){
  const info=pageInfo[page]||pageInfo.dashboard;
  document.getElementById("dashboardPage").classList.toggle("hidden",page!=="dashboard");
  document.getElementById("genericPage").classList.toggle("hidden",page==="dashboard");
  document.getElementById("crumb").textContent=info[0];
  document.getElementById("genericTitle").textContent=info[0];
  document.getElementById("genericDescription").textContent=info[1];
  document.getElementById("placeholderTitle").textContent=info[0]+" module";
  document.querySelectorAll(".nav-link").forEach(a=>a.classList.toggle("active",a.dataset.page===page));
  document.getElementById("sidebar").classList.remove("open");
}
document.querySelectorAll("[data-page]").forEach(a=>a.addEventListener("click",e=>{e.preventDefault();navigate(a.dataset.page)}));
document.getElementById("backDashboard").addEventListener("click",()=>navigate("dashboard"));
document.getElementById("mobileMenu").addEventListener("click",()=>document.getElementById("sidebar").classList.toggle("open"));
document.getElementById("notificationBtn").addEventListener("click",()=>alert("Notifications panel: connect this to live system notifications."));

if(window.Chart){
  new Chart(document.getElementById("revenueChart"),{type:"line",data:{labels:["May","Jun","Jul","Aug","Sep","Oct","Nov"],datasets:[{data:[3200,4100,3700,5200,4600,6100,7550],borderColor:"#159b72",backgroundColor:"rgba(21,155,114,.10)",fill:true,tension:.38,pointRadius:3,pointBackgroundColor:"#159b72",borderWidth:2}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>"$"+c.parsed.y.toLocaleString()}}},scales:{x:{grid:{display:false},ticks:{color:"#8997a0",font:{size:10}}},y:{beginAtZero:true,grid:{color:"#edf1f3"},ticks:{color:"#8997a0",font:{size:10},callback:v=>"$"+v/1000+"k"}}}}});
  new Chart(document.getElementById("statusChart"),{type:"doughnut",data:{labels:["Confirmed","Pending","Cancelled"],datasets:[{data:[186,32,30],backgroundColor:["#159b72","#e5a13e","#e27470"],borderWidth:0,hoverOffset:4}]},options:{cutout:"76%",responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}}}});
}
