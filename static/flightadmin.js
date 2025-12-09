// static/js/flightadmin.js
document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('flight-form');
  const message = document.getElementById('message');
  const tbody = document.getElementById('flights-tbody');
  const refreshBtn = document.getElementById('refresh-btn');

  const showMessage = (text, isSuccess = true) => {
    message.textContent = text;
    message.style.color = isSuccess ? '#007c00' : '#d70015';
    message.style.opacity = '1';
    setTimeout(() => message.style.opacity = '0.7', 4000);
  };

  const loadFlights = async () => {
    try {
      const res = await fetch('/api/admin/flights');
      if (!res.ok) throw new Error('Network error');
      const flights = await res.json();

      tbody.innerHTML = flights.map(f => `
        <tr>
          <td>${f.id}</td>
          <td><strong>${f.flightNumber}</strong></td>
          <td>${f.airline}</td>
          <td>${f.route}</td>
          <td>${f.departure}</td>
          <td>${f.arrival}</td>
          <td><span style="color:#ca8a04;font-weight:600;">${f.gate}</span></td>
          <td>${f.time}</td>
          <td><span class="status ${f.status}">${f.status}</span></td>
        </tr>
      `).join('');
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:60px;color:#888;">Loading failed</td></tr>`;
    }
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = {
      flightNumber: form.flightNumber.value.trim(),
      airline: form.airline.value.trim() || 'Unknown Airline',
      departure: form.departure.value.trim(),
      arrival: form.arrival.value.trim(),
      gate: form.gate.value.trim(),
      time: form.time.value.trim()
    };

    if (!data.flightNumber || !data.departure || !data.arrival) {
      showMessage('Please fill in all required fields', false);
      return;
    }

    try {
      const res = await fetch('/api/admin/flights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });

      const result = await res.json();
      if (res.ok) {
        showMessage(result.message, true);
        form.reset();
        form.gate.value = 'A12';
        form.time.value = '14:30';
        loadFlights();
      } else {
        showMessage(result.error || 'Failed', false);
      }
    } catch (err) {
      showMessage('Network error', false);
    }
  });

  refreshBtn.addEventListener('click', loadFlights);
  loadFlights();
});