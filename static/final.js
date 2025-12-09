// ===== Backend API base =====
const API_BASE = "http://127.0.0.1:5000/api/items";

// ===== Global state (from backend) =====
let allItems = [];        // 包含 LOST + FOUND 的所有紀錄
let searchText = "";
let sortBy = "ID";
let editingType = null;   // "LOST" / "FOUND" / null
let editingId = null;     // 正在編輯的那筆記錄 ID

// ---------- Utility: normalize text ----------
function normalizeText(text) {
  return (text || "").toLowerCase().trim();
}

// ---------- Color & category keywords ----------
const COLOR_KEYWORDS = [
  "black", "blue", "red", "green", "white",
  "silver", "gold", "yellow", "pink", "brown",
  "grey", "gray"
];

const CATEGORY_KEYWORDS = [
  "wallet", "bag", "backpack", "phone", "iphone",
  "android", "laptop", "passport", "id", "card",
  "keys", "key", "camera", "tablet"
];

function getColorScore(descA, descB) {
  const a = normalizeText(descA);
  const b = normalizeText(descB);
  let score = 0;
  COLOR_KEYWORDS.forEach(color => {
    if (a.includes(color) && b.includes(color)) {
      score += 2;
    }
  });
  return score;
}

function getCategoryScore(descA, descB) {
  const a = normalizeText(descA);
  const b = normalizeText(descB);
  let score = 0;
  CATEGORY_KEYWORDS.forEach(cat => {
    if (a.includes(cat) && b.includes(cat)) {
      score += 3;
    }
  });
  return score;
}

// ---------- Extract Gate / Terminal ----------
function extractTerminal(text) {
  const t = normalizeText(text);
  const m = t.match(/terminal\s*\d+/);
  return m ? m[0].replace(/\s+/g, "") : null; // terminal1
}

function extractGate(text) {
  const t = normalizeText(text);
  const m = t.match(/gate\s*\d+/);
  return m ? m[0].replace(/\s+/g, "") : null; // gate12
}

// ---------- Format datetime without seconds ----------
function formatDateTimeNoSeconds(dtStr) {
  if (!dtStr) return "";
  const d = new Date(dtStr);
  if (isNaN(d.getTime())) return dtStr;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const da = String(d.getDate()).padStart(2, "0");
  const h = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${da} ${h}:${mi}`;
}

// ---------- System message UI ----------
function setMessage(html, type) {
  const box = document.getElementById("message");
  if (!box) return;

  box.className = "message-panel";
  if (type === "success") box.classList.add("msg-success");
  else if (type === "error") box.classList.add("msg-error");
  else if (type === "info") box.classList.add("msg-info");

  box.innerHTML = html;
}

// ---------- Load all data from backend ----------
async function loadFromServer() {
  try {
    const res = await fetch(API_BASE);
    allItems = await res.json();
    updateTable();
  } catch (err) {
    console.error(err);
    setMessage("Cannot load data from backend.", "error");
  }
}

// ---------- Matching core ----------
function matchItem(list, desc, loc) {
  const normDesc = normalizeText(desc);
  const normLoc = normalizeText(loc);

  const terminal = extractTerminal(loc);
  const gate = extractGate(loc);

  let bestItem = null;
  let bestScore = 0;

  for (const item of list) {
    if ((item.status || "").toUpperCase() !== "OPEN") continue;

    const itemDesc = item.description || "";
    const itemLoc = item.location || "";

    let score = 0;

    score += getColorScore(itemDesc, desc);
    score += getCategoryScore(itemDesc, desc);

    const itemTerminal = extractTerminal(itemLoc);
    const itemGate = extractGate(itemLoc);

    if (terminal && itemTerminal && terminal === itemTerminal) {
      score += 2;
      if (gate && itemGate && gate === itemGate) {
        score += 1;
      }
    } else if (gate && itemGate && gate === itemGate) {
      score += 0.5;
    }

    if (normalizeText(itemDesc) === normDesc) score += 2;
    if (normalizeText(itemLoc) === normLoc) score += 2;

    if (score > bestScore) {
      bestScore = score;
      bestItem = item;
    }
  }

  return bestScore >= 5 ? bestItem : null;
}

// ---------- Search & Sort ----------
function onSearchChange() {
  searchText = normalizeText(document.getElementById("search_text").value);
  updateTable();
}

function onSortChange() {
  sortBy = document.getElementById("sort_by").value;
  updateTable();
}

function getStatusBadgeHtml(status) {
  const s = (status || "OPEN").toUpperCase();
  if (s === "RETURNED") {
    return `<span class="status-badge status-returned">RETURNED</span>`;
  }
  return `<span class="status-badge status-open">${s}</span>`;
}

// ---------- Table UI ----------
function updateTable() {
  const table = document.getElementById("recordTable");
  table.innerHTML = `
    <tr>
      <th>ID</th>
      <th>Type</th>
      <th>Description</th>
      <th>Location</th>
      <th>Date &amp; Time</th>
      <th>Status</th>
      <th>Linked ID</th>
      <th>Actions</th>
    </tr>
  `;

  let data = [...allItems];

  if (searchText) {
    data = data.filter(i =>
      normalizeText(i.description).includes(searchText) ||
      normalizeText(i.location).includes(searchText) ||
      normalizeText(i.name).includes(searchText)
    );
  }

  data.sort((a, b) => {
    if (sortBy === "DATE") return (a.dateTime || "").localeCompare(b.dateTime || "");
    if (sortBy === "TYPE") return (a.type || "").localeCompare(b.type || "");
    if (sortBy === "STATUS") return (a.status || "").localeCompare(b.status || "");
    return (a.id || 0) - (b.id || 0);
  });

  data.forEach(item => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${item.id}</td>
      <td>${item.type}</td>
      <td>${item.description || ""}</td>
      <td>${item.location || ""}</td>
      <td>${item.dateTime || ""}</td>
      <td>${getStatusBadgeHtml(item.status)}</td>
      <td>${item.linkedId || "-"}</td>
      <td>
        <button class="btn-primary" onclick="startEditItem('${item.type}', ${item.id})">Edit</button>
        <button class="btn-secondary" onclick="deleteItem('${item.type}', ${item.id})">Delete</button>
      </td>
    `;
    table.appendChild(tr);
  });
}

// ---------- Clear forms ----------
function clearLostForm() {
  lost_desc.value = "";
  lost_loc.value = "";
  lost_dt.value = "";
  lost_name.value = "";
  lost_phone.value = "";
}

function clearFoundForm() {
  found_desc.value = "";
  found_loc.value = "";
  found_dt.value = "";
  found_name.value = "";
  found_phone.value = "";
}

// ---------- Edit mode ----------
function resetEditingState() {
  editingType = null;
  editingId = null;
  lost_submit_btn.textContent = "Submit Lost Report";
  found_submit_btn.textContent = "Submit Found Report";
}

function startEditItem(type, id) {
  editingType = type;
  editingId = id;

  const item = allItems.find(i => i.id === id);
  if (!item) return;

  if (type === "LOST") {
    lost_desc.value = item.description || "";
    lost_loc.value = item.location || "";
    lost_name.value = item.name || "";
    lost_phone.value = item.phone || "";
    lost_submit_btn.textContent = "Update Lost Record";
  } else {
    found_desc.value = item.description || "";
    found_loc.value = item.location || "";
    found_name.value = item.name || "";
    found_phone.value = item.phone || "";
    found_submit_btn.textContent = "Update Found Record";
  }
}

// ---------- Delete ----------
async function deleteItem(type, id) {
  const item = allItems.find(i => i.id === id);
  if (!item) return;

  if (!confirm(`Delete ${type} ID ${id}?`)) return;

  try {
    if (item.linkedId != null) {
      await fetch(`${API_BASE}/${item.linkedId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "OPEN", linkedId: null })
      });
    }

    await fetch(`${API_BASE}/${id}`, { method: "DELETE" });

    resetEditingState();
    clearLostForm();
    clearFoundForm();

    await loadFromServer();
    setMessage(`${type} record ID ${id} deleted.`, "success");
  } catch (err) {
    console.error(err);
    setMessage("Delete failed.", "error");
  }
}

// ---------- LOST submit ----------
async function reportLost() {
  const desc = lost_desc.value;
  const loc = lost_loc.value;
  const dt = lost_dt.value;
  const name = lost_name.value;
  const phone = lost_phone.value;

  if (!desc || !loc) {
    setMessage("Description & Location required.", "error");
    return;
  }

  const formattedDt = formatDateTimeNoSeconds(dt);

  // ---- Edit mode ----
  if (editingType === "LOST") {
    await fetch(`${API_BASE}/${editingId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        description: desc,
        location: loc,
        dateTime: formattedDt || undefined,
        name,
        phone
      })
    });

    resetEditingState();
    clearLostForm();
    await loadFromServer();
    setMessage("LOST record updated.", "success");
    return;
  }

  // ---- Create mode ----
  const foundList = allItems.filter(i => i.type === "FOUND");
  const match = matchItem(foundList, desc, loc);

  const res = await fetch(API_BASE, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "LOST",
      description: desc,
      location: loc,
      dateTime: formattedDt,
      name,
      phone,
      status: match ? "RETURNED" : "OPEN",
      linkedId: match ? match.id : null
    })
  });

  const result = await res.json();
  const newId = result.id;

  if (match) {
    await fetch(`${API_BASE}/${match.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "RETURNED", linkedId: newId })
    });

    setMessage(`Matched with FOUND ID ${match.id}`, "success");
  } else {
    setMessage(`LOST recorded as ID ${newId}`, "success");
  }

  clearLostForm();
  await loadFromServer();
}

// ---------- FOUND submit ----------
async function reportFound() {
  const desc = found_desc.value;
  const loc = found_loc.value;
  const dt = found_dt.value;
  const name = found_name.value;
  const phone = found_phone.value;

  if (!desc || !loc) {
    setMessage("Description & Location required.", "error");
    return;
  }

  const formattedDt = formatDateTimeNoSeconds(dt);

  // ---- Edit mode ----
  if (editingType === "FOUND") {
    await fetch(`${API_BASE}/${editingId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        description: desc,
        location: loc,
        dateTime: formattedDt || undefined,
        name,
        phone
      })
    });

    resetEditingState();
    clearFoundForm();
    await loadFromServer();
    setMessage("FOUND record updated.", "success");
    return;
  }

  // ---- Create mode ----
  const lostList = allItems.filter(i => i.type === "LOST");
  const match = matchItem(lostList, desc, loc);

  const res = await fetch(API_BASE, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "FOUND",
      description: desc,
      location: loc,
      dateTime: formattedDt,
      name,
      phone,
      status: match ? "RETURNED" : "OPEN",
      linkedId: match ? match.id : null
    })
  });

  const result = await res.json();
  const newId = result.id;

  if (match) {
    await fetch(`${API_BASE}/${match.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "RETURNED", linkedId: newId })
    });

    setMessage(`Matched with LOST ID ${match.id}`, "success");
  } else {
    setMessage(`FOUND recorded as ID ${newId}`, "success");
  }

  clearFoundForm();
  await loadFromServer();
}

async function reloadFromServer() {
  await loadFromServer();
  setMessage("Data reloaded from backend.", "info");
}

window.reloadFromServer = reloadFromServer;

// ---------- Init ----------
window.addEventListener("DOMContentLoaded", () => {
  sortBy = document.getElementById("sort_by").value;
  loadFromServer();
});

// expose functions to HTML
window.reportLost = reportLost;
window.reportFound = reportFound;
window.onSearchChange = onSearchChange;
window.onSortChange = onSortChange;
window.startEditItem = startEditItem;
window.deleteItem = deleteItem;