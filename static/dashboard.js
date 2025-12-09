// dashboard.js - Airport Management System Dashboard JavaScript
// static/dashboard.js

// 全局变量
let userData = null;
let autoRefreshInterval = null;

// 显示/隐藏加载屏幕
function showLoading() {
  document.getElementById('loadingScreen').style.display = 'flex';
}

function hideLoading() {
  document.getElementById('loadingScreen').style.display = 'none';
}

// 检查用户登录状态
async function checkAuth() {
  try {
    const response = await fetch('/api/check_auth');
    const data = await response.json();

    if (response.ok && data.authenticated) {
      userData = data;
      updateUserInfo();
      return true;
    } else {
      // 未登录，跳转到登录页
      window.location.href = '/login';
      return false;
    }
  } catch (error) {
    console.error('认证检查失败:', error);
    window.location.href = '/login';
    return false;
  }
}

// 更新用户信息显示
function updateUserInfo() {
  if (userData) {
    const userNameEl = document.getElementById('userName');
    const userRoleEl = document.getElementById('userRole');

    userNameEl.textContent = userData.full_name || userData.username;

    // 根据角色设置徽章
    let roleBadge = '';
    if (userData.role === 'admin') {
      roleBadge = '<span class="role-badge role-admin">Administrator</span>';
    } else if (userData.role === 'manager') {
      roleBadge = '<span class="role-badge role-manager">Manager</span>';
    } else {
      roleBadge = '<span class="role-badge role-staff">Staff</span>';
    }

    userRoleEl.innerHTML = `${roleBadge}`;
  }
}

// 获取仪表板统计数据
async function loadDashboardStats() {
  try {
    const response = await fetch('/api/dashboard/stats');
    const data = await response.json();

    if (data.flights) {
      // 更新航班统计
      document.getElementById('totalFlights').textContent = data.flights.total_flights || 0;
      document.getElementById('boardingFlights').textContent = data.flights.boarding || 0;

      if (data.flights.delayed > 0) {
        document.getElementById('flightChange').textContent = `${data.flights.delayed} delayed`;
        document.getElementById('flightChange').className = 'stat-change negative';
      } else {
        document.getElementById('flightChange').textContent = 'On schedule';
        document.getElementById('flightChange').className = 'stat-change positive';
      }

      // 更新乘客统计
      document.getElementById('totalPassengers').textContent = data.passengers.total_passengers || 0;
      const checkedIn = data.passengers.checked_in || 0;
      const totalPassengers = data.passengers.total_passengers || 1;
      const checkinRate = Math.round((checkedIn / totalPassengers) * 100);
      document.getElementById('checkinRate').textContent = `${checkinRate}%`;
      document.getElementById('passengerChange').textContent = `${checkedIn} checked in`;

      // 更新登机状态
      if (data.flights.upcoming > 0) {
        document.getElementById('boardingStatus').textContent = `${data.flights.upcoming} upcoming`;
        document.getElementById('boardingStatus').className = 'stat-change';
      } else {
        document.getElementById('boardingStatus').textContent = 'No upcoming flights';
        document.getElementById('boardingStatus').className = 'stat-change';
      }
    }
  } catch (error) {
    console.error('加载统计数据失败:', error);
  }
}

// 获取航班状态
async function loadFlights() {
  const listElement = document.getElementById('passengerList');

  // 显示加载状态
  listElement.innerHTML = `
    <div class="loading-state">
      <div class="loading-spinner"></div>
      <div>Loading flight data...</div>
    </div>
  `;

  try {
    const response = await fetch('/api/flights');
    const flights = await response.json();

    if (!flights || flights.length === 0) {
      listElement.innerHTML = `
        <div class="empty-state">
          <div style="margin-bottom:16px;">No flights scheduled at the moment</div>
          <div style="font-size:14px; margin-top:8px;">Check back later for flight updates</div>
        </div>
      `;
      return;
    }

    // 格式化航班数据
    const formattedFlights = flights.map(flight => {
      // 格式化时间
      let timeStr = '--:--';
      if (flight.time) {
        timeStr = flight.time;
      } else if (flight.departure_time) {
        const date = new Date(flight.departure_time);
        timeStr = date.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
      }

      // 格式化航线
      let route = flight.route;
      if (!route && flight.departure_city && flight.arrival_city) {
        route = `${flight.departure_city} → ${flight.arrival_city}`;
      }

      // 航班号
      const flightNumber = flight.number || flight.flight_number || '--';

      // 登机口
      const gate = flight.gate || '--';

      // 状态
      const status = flight.status || 'Scheduled';

      return { flightNumber, route, gate, time: timeStr, status };
    });

    // 更新显示
    listElement.innerHTML = formattedFlights.map(f => `
      <div class="passenger-row">
        <div>${f.flightNumber}</div>
        <div>${f.route}</div>
        <div>${f.gate}</div>
        <div>${f.time}</div>
        <div class="status ${f.status}">${f.status}</div>
      </div>
    `).join('');

    // 更新最后刷新时间
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit', second:'2-digit'});
    document.getElementById('lastUpdated').textContent = `Last updated: ${timeStr}`;

  } catch (error) {
    console.error('加载航班数据失败:', error);
    listElement.innerHTML = `
      <div class="empty-state">
        <div style="margin-bottom:16px;">Unable to load flight data</div>
        <div style="font-size:14px; margin-top:8px;">Please check your connection and try again</div>
        <button class="refresh-btn" id="retryFlightsBtn" style="margin-top:20px;">
          Retry
        </button>
      </div>
    `;

    // 为重试按钮添加事件监听器
    document.getElementById('retryFlightsBtn')?.addEventListener('click', loadFlights);
  }
}

// 卡片悬停效果
function initCardHoverEffects() {
  document.querySelectorAll('.module-card').forEach(card => {
    card.addEventListener('mouseenter', () => {
      card.style.transform = 'translateY(-12px) scale(1.02)';
    });

    card.addEventListener('mouseleave', () => {
      card.style.transform = '';
    });
  });

  document.querySelectorAll('.stat-card').forEach(card => {
    card.addEventListener('mouseenter', () => {
      card.style.transform = 'translateY(-5px)';
    });

    card.addEventListener('mouseleave', () => {
      card.style.transform = '';
    });
  });
}

// 初始化自动刷新
function initAutoRefresh() {
  // 清除已有定时器
  if (autoRefreshInterval) {
    clearInterval(autoRefreshInterval);
  }

  // 设置每30秒刷新航班数据
  autoRefreshInterval = setInterval(loadFlights, 30000);

  // 设置每60秒刷新统计数据
  setInterval(loadDashboardStats, 60000);
}

// 登出功能
function initLogout() {
  document.getElementById('logoutBtn').addEventListener('click', async () => {
    try {
      // 显示加载状态
      const btn = document.getElementById('logoutBtn');
      const originalText = btn.textContent;
      btn.textContent = 'Logging out...';
      btn.disabled = true;

      // 调用登出API
      await fetch('/logout');

      // 清除本地存储
      sessionStorage.clear();
      localStorage.clear();

      // 跳转到登录页
      window.location.href = '/login';
    } catch (error) {
      console.error('登出失败:', error);
      alert('登出失败，请重试');
      location.reload();
    }
  });
}

// 页面初始化
async function initPage() {
  showLoading();

  try {
    // 1. 检查登录状态
    const isAuthenticated = await checkAuth();
    if (!isAuthenticated) return;

    // 2. 并行加载数据
    await Promise.all([
      loadDashboardStats(),
      loadFlights()
    ]);

    // 3. 初始化交互
    initCardHoverEffects();
    initLogout();
    initAutoRefresh();

    // 4. 为刷新按钮添加事件监听器
    document.getElementById('refreshFlightsBtn').addEventListener('click', loadFlights);

    // 5. 隐藏加载屏幕
    setTimeout(() => {
      hideLoading();
    }, 500);

  } catch (error) {
    console.error('页面初始化失败:', error);
    hideLoading();
    alert('系统初始化失败，请刷新页面重试');
  }
}

// 页面加载完成后执行初始化
document.addEventListener('DOMContentLoaded', initPage);

// 防止页面刷新时丢失滚动位置
window.addEventListener('beforeunload', () => {
  sessionStorage.setItem('scrollPosition', window.pageYOffset.toString());
});

window.addEventListener('load', () => {
  const scrollPosition = sessionStorage.getItem('scrollPosition');
  if (scrollPosition) {
    window.scrollTo(0, parseInt(scrollPosition));
    sessionStorage.removeItem('scrollPosition');
  }
});

// 错误处理
window.addEventListener('error', function(e) {
  console.error('页面错误:', e.error);
});

window.addEventListener('unhandledrejection', function(e) {
  console.error('未处理的Promise拒绝:', e.reason);
});