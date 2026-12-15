const rooms = [
 {
  id:1,name:"Deluxe Room",price:180,
  capacity:2,
  description:"Comfortable room with a queen bed, Wi-Fi and city views.",
  image:"https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=800"
 },
 {
  id:2,name:"Executive Suite",price:320,
  capacity:3,
  description:"Spacious suite with a king bed and premium facilities.",
  image:"https://images.unsplash.com/photo-1590490360182-c33d57733427?w=800"
 },
 {
  id:3,name:"Presidential Suite",price:550,
  capacity:4,
  description:"Luxury accommodation with elegant interiors and extra space.",
  image:"https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800"
 }
];

let selectedRoom = null;
let bookings = [];
try {
 bookings = JSON.parse(localStorage.getItem("hotelBookings") || "[]");
} catch (e) {
 bookings = [];
}

const $ = id => document.getElementById(id);

function saveBookings() {
 localStorage.setItem("hotelBookings",JSON.stringify(bookings));
}

function renderRooms() {
 $("roomList").innerHTML = rooms.map(room => `
  <article class="room">
   <img src="${room.image}" alt="${room.name}">
   <div class="room-content">
    <h3>${room.name}</h3>
    <p>${room.description}</p>
    <p>Maximum ${room.capacity} guests</p>
    <div class="room-bottom">
     <span class="price">RM ${room.price} <small>/ night</small></span>
     <button class="btn" data-book="${room.id}">Book Now</button>
    </div>
   </div>
  </article>
 `).join("");
}

function getDates() {
 const start = $("checkin").value;
 const end = $("checkout").value;
 const today = new Date();
 today.setHours(0,0,0,0);

 if (!start || !end) {
  alert("Please select check-in and check-out dates.");
  return null;
 }

 const a = new Date(start+"T00:00:00");
 const b = new Date(end+"T00:00:00");

 if (a < today || b <= a) {
  alert("Please select valid booking dates.");
  return null;
 }

 return {start,end,nights:Math.round((b-a)/86400000)};
}

function searchRooms() {
 if (!getDates()) return;
 $("rooms").scrollIntoView({behavior:"smooth"});
}

function bookRoom(id) {
 const dates = getDates();
 if (!dates) return;

 selectedRoom = rooms.find(r => r.id === id);

 const guests = Number($("guests").value);
 const count = Number($("roomCount").value);

 if (guests > selectedRoom.capacity * count) {
  alert("The selected room capacity is insufficient for your guests.");
  return;
 }

 const available = isAvailable(id,dates.start,dates.end,count);

 if (!available) {
  alert("Not enough rooms available for these dates.");
  return;
 }

 const total = selectedRoom.price * dates.nights * count;

 $("bookingSummary").innerHTML = `
  <b>${selectedRoom.name}</b><br>
  Check-in: ${dates.start}<br>
  Check-out: ${dates.end}<br>
  Nights: ${dates.nights}<br>
  Guests: ${guests}<br>
  Rooms: ${count}<br>
  <b>Total: RM ${total.toFixed(2)}</b>
 `;

 $("bookingModal").style.display = "block";
}

function isAvailable(roomId,start,end,count) {
 const capacity = 5;
 const overlapping = bookings.filter(b =>
  b.roomId === roomId &&
  b.status === "Confirmed" &&
  b.checkin < end &&
  b.checkout > start
 );

 const dates = [];
 let current = new Date(start+"T00:00:00");
 const last = new Date(end+"T00:00:00");

 while(current < last) {
  dates.push(current.toISOString().slice(0,10));
  current.setDate(current.getDate()+1);
 }

 return dates.every(date => {
  const used = overlapping
   .filter(b => b.checkin <= date && b.checkout > date)
   .reduce((sum,b) => sum + b.roomCount,0);
  return used + count <= capacity;
 });
}

$("bookingForm").addEventListener("submit",function(e) {
 e.preventDefault();

 const dates = getDates();
 if (!dates || !selectedRoom) return;

 const count = Number($("roomCount").value);
 const guests = Number($("guests").value);

 if (guests > selectedRoom.capacity * count ||
     !isAvailable(selectedRoom.id,dates.start,dates.end,count)) {
  alert("Room availability has changed. Please search again.");
  closeModal("bookingModal");
  return;
 }

 const booking = {
  reference:"GH"+Date.now().toString().slice(-9),
  roomId:selectedRoom.id,
  roomName:selectedRoom.name,
  customer:$("customerName").value.trim(),
  email:$("customerEmail").value.trim(),
  phone:$("customerPhone").value.trim(),
  requests:$("requests").value.trim(),
  checkin:dates.start,
  checkout:dates.end,
  guests,
  roomCount:count,
  total:selectedRoom.price*dates.nights*count,
  status:"Confirmed",
  created:new Date().toISOString()
 };

 bookings.push(booking);
 saveBookings();

 closeModal("bookingModal");

 alert(
  "BOOKING CONFIRMED!\n\n"+
  "Reference: "+booking.reference+
  "\nGuest: "+booking.customer+
  "\nRoom: "+booking.roomName+
  "\nTotal: RM "+booking.total.toFixed(2)
 );

 this.reset();
});

function showAdmin() {
 renderBookings();
 $("adminModal").style.display="block";
}

function renderBookings() {
 if (!bookings.length) {
  $("bookingList").innerHTML="<p>No bookings found.</p>";
  return;
 }

 $("bookingList").innerHTML=bookings.map((b,i)=>`
  <div class="booking-item">
   <b>${b.reference}</b> - ${b.status}<br>
   Guest: ${escapeHTML(b.customer)}<br>
   Room: ${escapeHTML(b.roomName)}<br>
   Date: ${b.checkin} to ${b.checkout}<br>
   Total: RM ${b.total.toFixed(2)}<br>
   ${b.status==="Confirmed"?
    `<button class="cancel" data-cancel="${i}">Cancel</button>`:""}
  </div>
 `).join("");
}

function cancelBooking(index) {
 if (!confirm("Cancel this booking?")) return;
 bookings[index].status="Cancelled";
 saveBookings();
 renderBookings();
}

function exportCSV() {
 const headers=["Reference","Customer","Email","Phone","Room","Check-in","Check-out","Guests","Rooms","Total","Status"];
 const rows=bookings.map(b=>[
  b.reference,b.customer,b.email,b.phone,b.roomName,
  b.checkin,b.checkout,b.guests,b.roomCount,b.total,b.status
 ]);

 const quote = value => '"'+String(value??"").replace(/"/g,'""')+'"';
 const csv=[headers,...rows].map(row=>row.map(quote).join(",")).join("\r\n");
 const blob=new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"});
 const url=URL.createObjectURL(blob);
 const a=document.createElement("a");
 a.href=url;
 a.download="hotel-bookings.csv";
 a.click();
 URL.revokeObjectURL(url);
}

function escapeHTML(value) {
 return String(value).replace(/[&<>"']/g,c=>({
  "&":"&amp;","<":"&lt;",">":"&gt;",
  '"':"&quot;","'":"&#39;"
 })[c]);
}

function closeModal(id) {
 $(id).style.display="none";
}

/* ---- event listeners (replaces inline onclick handlers) ---- */
$("adminBtn").addEventListener("click",showAdmin);
$("searchBtn").addEventListener("click",searchRooms);
$("exportBtn").addEventListener("click",exportCSV);
document.querySelectorAll("[data-close]").forEach(el =>
 el.addEventListener("click",() => closeModal(el.dataset.close))
);
$("roomList").addEventListener("click",e => {
 const btn = e.target.closest("[data-book]");
 if (btn) bookRoom(Number(btn.dataset.book));
});
$("bookingList").addEventListener("click",e => {
 const btn = e.target.closest("[data-cancel]");
 if (btn) cancelBooking(Number(btn.dataset.cancel));
});

/* ---- default dates ---- */
const today=new Date();
const localDate=d=>{
 const year=d.getFullYear();
 const month=String(d.getMonth()+1).padStart(2,"0");
 const day=String(d.getDate()).padStart(2,"0");
 return `${year}-${month}-${day}`;
};
$("checkin").min=localDate(today);
$("checkin").value=localDate(today);
const tomorrow=new Date(today);
tomorrow.setDate(tomorrow.getDate()+1);
$("checkout").min=localDate(tomorrow);
$("checkout").value=localDate(tomorrow);

$("checkin").addEventListener("change",()=>{
 const next=new Date($("checkin").value+"T00:00:00");
 next.setDate(next.getDate()+1);
 $("checkout").min=localDate(next);
 if ($("checkout").value <= $("checkin").value)
  $("checkout").value=localDate(next);
});

renderRooms();
