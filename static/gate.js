// static/gate.js
const API = "/api/gate";

async function loadAll() {
  try {
    const [flights, allGates, availGates] = await Promise.all([
      fetch(`${API}/flights`).then(r => r.json()),
      fetch(`${API}/gates`).then(r => r.json()),
      fetch(`${API}/available`).then(r => r.json())
    ]);

    // 航班表格
    document.getElementById("flightsBody").innerHTML = flights.map(f => `
      <tr>
        <td>${f.id}</td>
        <td>${f.flight_no}</td>
        <td><strong>${f.gate_id || "<span style='color:#888;'>Not Assigned</span>"}</strong></td>
      </tr>
    `).join("");

    // 下拉選單：所有航班
    document.getElementById("flightSelect").innerHTML =
      '<option value="">Select Flight</option>' +
      flights.map(f => `<option value="${f.id}">${f.id} — ${f.flight_no}</option>`).join("");

    // 登機口狀態表格
    document.getElementById("gatesBody").innerHTML = allGates.map(g => `
      <tr>
        <td>${g.id}</td>
        <td>
          <span class="status ${g.available ? 'Boarding' : 'Departed'}">
            ${g.available ? "AVAILABLE" : "OCCUPIED"}
          </span>
        </td>
      </tr>
    `).join("");

    // 下拉選單：僅可用登機口
    document.getElementById("gateSelect").innerHTML =
      '<option value="">Select Gate</option>' +
      availGates.map(g => `<option value="${g.id}">${g.id}</option>`).join("");

  } catch (err) {
    document.getElementById("status").textContent = "Connection failed";
    document.getElementById("status").style.color = "#d70015";
  }
}

document.getElementById("assignBtn").onclick = async () => {
  const flightId = document.getElementById("flightSelect").value;
  const gateId = document.getElementById("gateSelect").value;
  const statusEl = document.getElementById("status");

  if (!flightId || !gateId) {
    statusEl.textContent = "Please select both flight and gate";
    statusEl.style.color = "#d70015";
    return;
  }

  statusEl.textContent = "Assigning...";
  statusEl.style.color = "#666";

  try {
    const res = await fetch(`${API}/assign`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ flightId, gateId })
    });

    if (res.ok) {
      statusEl.textContent = `Gate ${gateId} assigned to ${flightId}!`;
      statusEl.style.color = "#007c00";
      loadAll();
    } else {
      const data = await res.json();
      statusEl.textContent = data.reason === "unavailable"
        ? "Gate already taken!"
        : "Assignment failed";
      statusEl.style.color = "#d70015";
      loadAll();
    }
  } catch (err) {
    statusEl.textContent = "Network error";
    statusEl.style.color = "#d70015";
  }
};

// 啟動
loadAll();
setInterval(loadAll, 10000);