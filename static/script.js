// static/script.js
// 現在這個檔案同時負責：原本的 checkin + 我們整合進來的完整新功能

// =============== 原始 Check-in 表單提交邏輯（保留你原本的寫法風格）===============
document.getElementById("checkInForm")?.addEventListener("submit", async function(e) {
  e.preventDefault();

  const passenger = {
    name: document.getElementById("name").value.trim(),
    flight: document.getElementById("flight").value.trim().toUpperCase(),
    seat: document.getElementById("seat").value.trim().toUpperCase()
  };

  const msgEl = document.getElementById("Message") || document.getElementById("message");

  try {
    const response = await fetch("/api/checkin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(passenger)
    });

    const data = await response.json();

    msgEl.innerText = data.message || "Unknown response";
    if (response.ok) {
      msgEl.style.color = "#007c00";
      if (data.message.includes("Successful")) {
        alert("Check-in successful! Welcome aboard.");
        document.getElementById("checkInForm").reset();
        // 觸發即時更新列表（如果頁面上有）
        if (typeof loadCheckedIn === "function") loadCheckedIn();
      }
    } else {
      msgEl.style.color = "#d70015";
      alert(data.message || "Check-in failed");
    }
  } catch (error) {
    console.error("Error:", error);
    msgEl.innerText = "Network error";
    msgEl.style.color = "red";
  }
});

// =============== 新增：即時載入已報到乘客列表（只在 checkin 頁面執行）===============
async function loadCheckedIn() {
  if (!document.getElementById("checkedInList")) return; // 只有 checkin 頁面有這個元素

  try {
    const [flightRes, passengerRes] = await Promise.all([
      fetch('/api/flights'),
      fetch('/api/passengers')
    ]);
    const flights = await flightRes.json();
    const passengers = await passengerRes.json();

    const checkedIn = passengers.filter(p => p.status === "yes");

    document.getElementById('checkedInList').innerHTML = checkedIn.length === 0
      ? '<div style="padding:60px; text-align:center; color:#888; font-size:18px;">No passengers checked in yet</div>'
      : checkedIn.map(p => `
          <div class="passenger-row">
            <div>${p.name}</div>
            <div>${p.flight}<br><span style="font-size:14px;color:#666;">${p.route}</span></div>
            <div>${p.seat}</div>
            <div>${p.gate}</div>
            <div class="status Boarding">Checked In</div>
          </div>
        `).join('');
  } catch (err) {
    document.getElementById('checkedInList').innerHTML =
      '<div style="padding:60px; text-align:center; color:#d70015;">Loading failed</div>';
  }
}

// 頁面載入完成後自動執行（只在 checkin 頁面）
if (window.location.pathname === "/checkin") {
  loadCheckedIn();
  setInterval(loadCheckedIn, 12000);
}
