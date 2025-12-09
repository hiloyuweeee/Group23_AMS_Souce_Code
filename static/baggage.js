// static/js/baggage.js
document.addEventListener('DOMContentLoaded', () => {
  let flights = [];
  let exceptions = [];
  let screening = [];

  // 從後端載入數據
  async function loadData() {
    try {
      const res = await fetch('/api/baggage/data');
      const data = await res.json();
      flights = data.flights;
      exceptions = data.exceptions;
      screening = data.screening;
      renderAll();
    } catch (e) {
      console.error(e);
    }
  }

  function renderAll() {
    renderKPIs();
    renderFlights();
    renderExceptions();
    renderScreening();
  }

  function renderKPIs() {
    let totalBags = 0;
    let inTransit = 0;

    flights.forEach(f => {
      totalBags += f.bags.length;
      inTransit += f.bags.filter(b => b.status === "In Transit").length;
    });

    document.querySelector('#total-bags .card-value').textContent = totalBags;
    document.querySelector('#bags-in-transit .card-value').textContent = inTransit;
    document.querySelector('#exceptions-count .card-value').textContent = exceptions.length;
  }

  function renderFlights() {
    const tbody = document.querySelector('#flights-table tbody');
    tbody.innerHTML = '';

    flights.forEach(f => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${f.number}</td>
        <td>${f.origin} → ${f.destination}</td>
        <td class="status ${f.status.toLowerCase().replace(' ', '-')}" >${f.status}</td>
        <td>${f.bags.length}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  function renderExceptions() {
    const tbody = document.querySelector('#exceptions-table tbody');
    tbody.innerHTML = '';

    if (exceptions.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#888;padding:40px;">No active exceptions</td></tr>';
      return;
    }

    exceptions.forEach(ex => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${ex.tagId}</td>
        <td>${ex.reason}</td>
        <td>${ex.lastSeen}</td>
        <td><button class="btn-primary" style="padding:8px 16px;font-size:14px;">View</button></td>
      `;
      tbody.appendChild(tr);
    });
  }

  function renderScreening() {
    const tbody = document.querySelector('#screening-table tbody');
    tbody.innerHTML = '';

    screening.forEach(ev => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${ev.tagId}</td>
        <td>${ev.level}</td>
        <td>${ev.status}</td>
        <td>${ev.time}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  // 搜尋功能
  document.querySelector('#bag-search-btn').addEventListener('click', () => {
    const q = document.querySelector('#bag-search-input').value.trim().toLowerCase();
    const resultDiv = document.querySelector('#bag-search-result');

    if (!q) {
      resultDiv.innerHTML = '<div style="color:#888;">Enter bag tag or PNR</div>';
      return;
    }

    let found = null;
    flights.forEach(f => {
      f.bags.forEach(b => {
        if (b.tagId.toLowerCase() === q || b.passenger.toLowerCase().includes(q)) {
          found = {bag: b, flight: f};
        }
      });
    });

    if (!found) {
      resultDiv.innerHTML = '<div style="color:#d70015;">No bag found</div>';
    } else {
      resultDiv.innerHTML = `
        <div style="font-size:18px;margin-bottom:12px;"><strong>Bag Found</strong></div>
        <div>Tag: <strong>${found.bag.tagId}</strong></div>
        <div>Passenger: ${found.bag.passenger}</div>
        <div>Status: ${found.bag.status}</div>
        <div>Location: ${found.bag.location}</div>
        <div style="margin-top:8px;color:#666;">Flight ${found.flight.number} (${found.flight.origin} → ${found.flight.destination})</div>
      `;
    }
  });

  loadData();
});