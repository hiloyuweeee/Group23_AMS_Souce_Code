# ams.py —— 集成 MySQL 版本
from flask import Flask, render_template, jsonify, request, session, redirect, url_for
from flask_cors import CORS
from datetime import datetime, timedelta
import mysql.connector
from mysql.connector import Error
import bcrypt
import json
from functools import wraps

app = Flask(__name__)
CORS(app)
app.secret_key = 'airport_system_secret_key_2024'

# MySQL 数据库配置
DB_CONFIG = {
    'host': 'localhost',
    'port': 3306,
    'user': 'root',
    'password': 'Relife050310',  # 修改为你的密码
    'database': 'airport_management',
    'raise_on_warnings': True,
    'charset': 'utf8mb4'
}


def get_db_connection():
    """获取数据库连接"""
    try:
        connection = mysql.connector.connect(**DB_CONFIG)
        return connection
    except Error as e:
        print(f"数据库连接错误: {e}")
        return None


def execute_query(query, params=None, fetch_one=False, fetch_all=False, commit=False):
    """执行 SQL 查询的通用函数"""
    connection = get_db_connection()
    if not connection:
        return None

    cursor = None
    try:
        cursor = connection.cursor(dictionary=True)
        cursor.execute(query, params or ())

        if commit:
            connection.commit()
            result = cursor.lastrowid
        elif fetch_one:
            result = cursor.fetchone()
        elif fetch_all:
            result = cursor.fetchall()
        else:
            result = None

        return result

    except Error as e:
        print(f"查询执行错误: {e}")
        if connection:
            connection.rollback()
        return None
    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


# 登录验证装饰器
def login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if not session.get('logged_in'):
            return redirect(url_for('login'))
        return f(*args, **kwargs)

    return decorated_function


# ==================== 用户认证相关 ====================
@app.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        data = request.get_json()
        username = data.get('username', '').strip()
        password = data.get('password', '')

        # 查询用户
        user = execute_query(
            "SELECT * FROM users WHERE username = %s AND is_active = TRUE",
            (username,),
            fetch_one=True
        )

        if user:
            # 直接比较明文密码（现在数据库中存储的是明文）
            if password == user['password_hash']:  # 注意：这里使用 password_hash 字段存储明文密码
                print(f"[DEBUG] 密码验证成功: {username}")

                # 更新最后登录时间
                execute_query(
                    "UPDATE users SET last_login = NOW() WHERE id = %s",
                    (user['id'],),
                    commit=True
                )

                # 设置 session
                session['logged_in'] = True
                session['user_id'] = user['id']
                session['username'] = user['username']
                session['role'] = user['role']
                session['full_name'] = user['full_name']

                # 记录操作日志
                execute_query(
                    """INSERT INTO operation_logs (user_id, action, table_name, ip_address)
                       VALUES (%s, %s, %s, %s)""",
                    (user['id'], 'login', 'users', request.remote_addr),
                    commit=True
                )

                return jsonify({
                    'success': True,
                    'message': '登录成功',
                    'user': {
                        'username': user['username'],
                        'role': user['role'],
                        'full_name': user['full_name']
                    }
                })
            else:
                print(f"[DEBUG] 密码验证失败: {username}")
                return jsonify({
                    'success': False,
                    'message': '用户名或密码错误'
                }), 401
        else:
            print(f"[DEBUG] 用户未找到: {username}")
            return jsonify({
                'success': False,
                'message': '用户名或密码错误'
            }), 401

    return render_template('login.html')


@app.route('/logout')
def logout():
    # 记录操作日志
    if session.get('user_id'):
        execute_query(
            """INSERT INTO operation_logs (user_id, action, table_name, ip_address)
               VALUES (%s, %s, %s, %s)""",
            (session['user_id'], 'logout', 'users', request.remote_addr),
            commit=True
        )

    session.clear()
    return redirect(url_for('login'))


@app.route('/api/check_auth')
def check_auth():
    if session.get('logged_in'):
        return jsonify({
            'authenticated': True,
            'username': session.get('username'),
            'role': session.get('role'),
            'full_name': session.get('full_name')
        })
    return jsonify({'authenticated': False}), 401


# ==================== 航班相关 API ====================
@app.route('/api/flights')
def api_flights():
    # 获取所有航班，包括登机口信息
    flights = execute_query("""
                            SELECT f.*, g.id as gate_id, g.is_available as gate_available
                            FROM flights f
                                     LEFT JOIN gates g ON f.gate = g.id
                            ORDER BY f.departure_time
                            """, fetch_all=True)

    if flights:
        # 格式化时间
        for flight in flights:
            flight['time'] = flight['departure_time'].strftime('%H:%M') if flight['departure_time'] else '00:00'
            flight['route'] = f"{flight['departure_city']}→{flight['arrival_city']}"
            flight['gate'] = flight['gate_id'] or flight['gate']
    else:
        flights = []

    return jsonify(flights)


@app.route('/api/admin/flights', methods=['GET', 'POST'])
@login_required
def admin_flights():
    if request.method == 'GET':
        flights = execute_query("SELECT * FROM flights ORDER BY departure_time", fetch_all=True)
        return jsonify(flights or [])

    # POST 请求：添加/更新航班
    data = request.get_json()
    flight_number = data.get('flightNumber', '').strip().upper()

    if not flight_number:
        return jsonify({'error': '航班号不能为空'}), 400

    # 检查航班是否已存在
    existing = execute_query(
        "SELECT id FROM flights WHERE flight_number = %s",
        (flight_number,),
        fetch_one=True
    )

    if existing:
        # 更新现有航班
        execute_query("""
                      UPDATE flights
                      SET airline        = %s,
                          departure_city = %s,
                          arrival_city   = %s,
                          departure_time = %s,
                          arrival_time   = %s,
                          status         = %s,
                          capacity       = %s,
                          updated_at     = NOW()
                      WHERE id = %s
                      """, (
                          data.get('airline', ''),
                          data.get('departure', '').strip(),
                          data.get('arrival', '').strip(),
                          data.get('departureTime') or datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
                          data.get('arrivalTime') or (datetime.now() + timedelta(hours=2)).strftime(
                              '%Y-%m-%d %H:%M:%S'),
                          data.get('status', 'Scheduled'),
                          data.get('capacity', 180),
                          existing['id']
                      ), commit=True)

        # 记录操作日志
        execute_query(
            """INSERT INTO operation_logs (user_id, action, table_name, record_id, details, ip_address)
               VALUES (%s, %s, %s, %s, %s, %s)""",
            (session['user_id'], 'update', 'flights', existing['id'],
             json.dumps({'flight_number': flight_number}), request.remote_addr),
            commit=True
        )

        return jsonify({'message': '航班信息已更新'}), 200
    else:
        # 添加新航班
        new_id = execute_query("""
                               INSERT INTO flights (flight_number, airline, departure_city, arrival_city,
                                                    departure_time, arrival_time, status, capacity)
                               VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                               """, (
                                   flight_number,
                                   data.get('airline', ''),
                                   data.get('departure', '').strip(),
                                   data.get('arrival', '').strip(),
                                   data.get('departureTime') or datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
                                   data.get('arrivalTime') or (datetime.now() + timedelta(hours=2)).strftime(
                                       '%Y-%m-%d %H:%M:%S'),
                                   data.get('status', 'Scheduled'),
                                   data.get('capacity', 180)
                               ), commit=True)

        # 记录操作日志
        if new_id:
            execute_query(
                """INSERT INTO operation_logs (user_id, action, table_name, record_id, details, ip_address)
                   VALUES (%s, %s, %s, %s, %s, %s)""",
                (session['user_id'], 'create', 'flights', new_id,
                 json.dumps({'flight_number': flight_number}), request.remote_addr),
                commit=True
            )

        return jsonify({'message': '航班已添加', 'id': new_id}), 201


# ==================== 乘客相关 API ====================
@app.route("/api/passengers")
@login_required
def get_passengers():
    passengers = execute_query("""
                               SELECT p.*,
                                      f.flight_number,
                                      f.departure_city,
                                      f.arrival_city,
                                      f.gate,
                                      f.departure_time,
                                      f.status as flight_status
                               FROM passengers p
                                        JOIN flights f ON p.flight_id = f.id
                               ORDER BY f.departure_time, p.last_name
                               """, fetch_all=True)

    result = []
    for p in passengers or []:
        result.append({
            'id': p['id'],
            'name': f"{p['first_name']} {p['last_name']}",
            'passenger_code': p['passenger_code'],
            'flight': p['flight_number'],
            'route': f"{p['departure_city']}→{p['arrival_city']}",
            'gate': p['gate'] or '—',
            'seat': p['seat_number'] or '—',
            'checkin_status': p['checkin_status'],
            'security_status': p['security_status'],
            'status': '已值机' if p['checkin_status'] else '未值机',
            'passport': p['passport_number']
        })

    return jsonify(result)


@app.route("/api/checkin", methods=["POST"])
@login_required
def check_in():
    data = request.get_json()

    # 通过乘客代码或姓名+航班+座位查找
    passenger_code = data.get('passengerCode', '').strip()
    if passenger_code:
        passenger = execute_query(
            "SELECT * FROM passengers WHERE passenger_code = %s",
            (passenger_code,),
            fetch_one=True
        )
    else:
        # 通过姓名、航班、座位查找
        flight = execute_query(
            "SELECT id FROM flights WHERE flight_number = %s",
            (data.get('flight', '').strip().upper(),),
            fetch_one=True
        )

        if not flight:
            return jsonify({'success': False, 'message': '航班不存在'}), 404

        passenger = execute_query("""
                                  SELECT *
                                  FROM passengers
                                  WHERE first_name LIKE %s
                                    AND flight_id = %s
                                    AND seat_number = %s
                                  """, (
                                      f"%{data.get('name', '').strip().split()[0]}%",
                                      flight['id'],
                                      data.get('seat', '').strip().upper()
                                  ), fetch_one=True)

    if not passenger:
        return jsonify({'success': False, 'message': '乘客未找到'}), 404

    if passenger['checkin_status']:
        return jsonify({'success': True, 'message': '乘客已完成值机'})

    # 更新值机状态
    execute_query(
        "UPDATE passengers SET checkin_status = TRUE, updated_at = NOW() WHERE id = %s",
        (passenger['id'],),
        commit=True
    )

    # 记录操作日志
    execute_query(
        """INSERT INTO operation_logs (user_id, action, table_name, record_id, details, ip_address)
           VALUES (%s, %s, %s, %s, %s, %s)""",
        (session['user_id'], 'checkin', 'passengers', passenger['id'],
         json.dumps({'passenger_code': passenger['passenger_code']}), request.remote_addr),
        commit=True
    )

    return jsonify({
        'success': True,
        'message': '值机成功！',
        'passenger': {
            'name': f"{passenger['first_name']} {passenger['last_name']}",
            'seat': passenger['seat_number'],
            'flight': passenger['flight_id']  # 需要进一步查询航班号
        }
    })


# ==================== 登机口相关 API ====================
@app.route("/api/gate/flights")
@login_required
def gate_flights():
    flights = execute_query("""
                            SELECT f.id, f.flight_number, f.gate, f.departure_time, f.status
                            FROM flights f
                            WHERE f.departure_time BETWEEN NOW() AND NOW() + INTERVAL 6 HOUR
                            ORDER BY f.departure_time
                            """, fetch_all=True)

    result = []
    for f in flights or []:
        result.append({
            'flight_no': f['flight_number'],
            'gate_id': f['gate'],
            'departure_time': f['departure_time'].strftime('%H:%M') if f['departure_time'] else '',
            'status': f['status']
        })

    return jsonify(result)


@app.route("/api/gate/gates")
@login_required
def gate_gates():
    gates = execute_query("""
                          SELECT g.*, f.flight_number as assigned_flight
                          FROM gates g
                                   LEFT JOIN flights f ON g.id = f.gate
                          ORDER BY g.terminal, g.id
                          """, fetch_all=True)

    return jsonify(gates or [])


@app.route("/api/gate/assign", methods=["POST"])
@login_required
def gate_assign():
    data = request.get_json()
    flight_number = data.get('flightId', '').strip()
    gate_id = data.get('gateId', '').strip().upper()

    if not flight_number or not gate_id:
        return jsonify({'ok': False, 'msg': '缺少必要参数'}), 400

    # 检查登机口是否可用
    gate = execute_query(
        "SELECT is_available FROM gates WHERE id = %s",
        (gate_id,),
        fetch_one=True
    )

    if not gate:
        return jsonify({'ok': False, 'msg': '登机口不存在'}), 404

    if not gate['is_available']:
        # 检查是否已被同一航班占用
        current_flight = execute_query(
            "SELECT flight_number FROM flights WHERE gate = %s",
            (gate_id,),
            fetch_one=True
        )

        if not current_flight or current_flight['flight_number'] != flight_number:
            return jsonify({'ok': False, 'msg': '登机口已被占用'}), 409

    # 开始事务
    connection = get_db_connection()
    if not connection:
        return jsonify({'ok': False, 'msg': '数据库连接失败'}), 500

    cursor = None
    try:
        cursor = connection.cursor(dictionary=True)

        # 释放旧登机口
        cursor.execute("""
                       UPDATE gates
                       SET is_available      = TRUE,
                           current_flight_id = NULL
                       WHERE current_flight_id IN (SELECT id
                                                   FROM flights
                                                   WHERE flight_number = %s)
                       """, (flight_number,))

        # 占用新登机口
        cursor.execute("""
                       UPDATE gates
                       SET is_available      = FALSE,
                           current_flight_id = (SELECT id FROM flights WHERE flight_number = %s)
                       WHERE id = %s
                       """, (flight_number, gate_id))

        # 更新航班信息
        cursor.execute("""
                       UPDATE flights
                       SET gate       = %s,
                           updated_at = NOW()
                       WHERE flight_number = %s
                       """, (gate_id, flight_number))

        connection.commit()

        # 记录操作日志
        cursor.execute("""
                       INSERT INTO operation_logs (user_id, action, table_name, details, ip_address)
                       VALUES (%s, %s, %s, %s, %s)
                       """, (
                           session['user_id'],
                           'gate_assign',
                           'flights',
                           json.dumps({'flight_number': flight_number, 'gate': gate_id}),
                           request.remote_addr
                       ))
        connection.commit()

        return jsonify({'ok': True, 'msg': '登机口分配成功'})

    except Error as e:
        connection.rollback()
        return jsonify({'ok': False, 'msg': f'分配失败: {str(e)}'}), 500
    finally:
        if cursor:
            cursor.close()
        if connection:
            connection.close()


# ==================== 行李相关 API ====================
@app.route('/api/baggage/data')
@login_required
def baggage_data():
    # 获取所有行李
    baggage = execute_query("""
                            SELECT b.*,
                                   CONCAT(p.first_name, ' ', p.last_name) as passenger_name,
                                   f.flight_number,
                                   f.departure_city,
                                   f.arrival_city
                            FROM baggage b
                                     JOIN passengers p ON b.passenger_id = p.id
                                     JOIN flights f ON b.flight_id = f.id
                            ORDER BY b.created_at DESC
                            """, fetch_all=True)

    # 获取异常行李
    exceptions = execute_query("""
                               SELECT b.*,
                                      CONCAT(p.first_name, ' ', p.last_name) as passenger_name,
                                      f.flight_number
                               FROM baggage b
                                        JOIN passengers p ON b.passenger_id = p.id
                                        JOIN flights f ON b.flight_id = f.id
                               WHERE b.exception_note IS NOT NULL
                                  OR b.status = 'Lost'
                                  OR b.screening_status = 'Flagged'
                               ORDER BY b.created_at DESC
                               """, fetch_all=True)

    # 获取需要安检的行李
    screening = execute_query("""
                              SELECT b.*,
                                     CONCAT(p.first_name, ' ', p.last_name) as passenger_name,
                                     f.flight_number
                              FROM baggage b
                                       JOIN passengers p ON b.passenger_id = p.id
                                       JOIN flights f ON b.flight_id = f.id
                              WHERE b.screening_status IN ('Pending', 'Flagged')
                              ORDER BY b.security_level DESC, b.created_at
                              """, fetch_all=True)

    return jsonify({
        'bags': baggage or [],
        'exceptions': exceptions or [],
        'screening': screening or []
    })


# ==================== 失物招领 API ====================
@app.route("/api/items", methods=["GET", "POST"])
@login_required
def items():
    if request.method == 'GET':
        items = execute_query("""
                              SELECT *
                              FROM lost_items
                              WHERE status != 'Disposed'
                              ORDER BY found_time DESC
                              """, fetch_all=True)

        # 格式化时间
        for item in items or []:
            if item['found_time']:
                item['found_time'] = item['found_time'].strftime('%Y-%m-%d %H:%M')
            if item['claimed_date']:
                item['claimed_date'] = item['claimed_date'].strftime('%Y-%m-%d %H:%M')

        return jsonify(items or [])

    # POST 请求：添加失物
    data = request.get_json()
    new_id = execute_query("""
                           INSERT INTO lost_items (item_name, description, location_found, status, storage_location)
                           VALUES (%s, %s, %s, %s, %s)
                           """, (
                               data.get('name', '').strip(),
                               data.get('description', '').strip(),
                               data.get('location', '').strip(),
                               'Open',
                               data.get('storage', '失物招领处')
                           ), commit=True)

    if new_id:
        # 记录操作日志
        execute_query(
            """INSERT INTO operation_logs (user_id, action, table_name, record_id, details, ip_address)
               VALUES (%s, %s, %s, %s, %s, %s)""",
            (session['user_id'], 'create', 'lost_items', new_id,
             json.dumps({'item_name': data.get('name')}), request.remote_addr),
            commit=True
        )

    return jsonify({'success': True, 'id': new_id})


@app.route("/api/items/<int:item_id>", methods=["PUT", "DELETE"])
@login_required
def update_item(item_id):
    if request.method == 'PUT':
        # 更新失物状态（认领）
        data = request.get_json()
        execute_query("""
                      UPDATE lost_items
                      SET status          = %s,
                          claimed_by_name = %s,
                          claimed_date    = NOW()
                      WHERE id = %s
                      """, (
                          data.get('status', 'Claimed'),
                          data.get('claimed_by', '').strip(),
                          item_id
                      ), commit=True)

        # 记录操作日志
        execute_query(
            """INSERT INTO operation_logs (user_id, action, table_name, record_id, details, ip_address)
               VALUES (%s, %s, %s, %s, %s, %s)""",
            (session['user_id'], 'update', 'lost_items', item_id,
             json.dumps({'status': data.get('status')}), request.remote_addr),
            commit=True
        )

        return jsonify({'success': True})

    elif request.method == 'DELETE':
        # 标记为已处理
        execute_query("""
                      UPDATE lost_items
                      SET status = 'Disposed',
                          notes  = CONCAT(COALESCE(notes, ''), ' | 系统删除于', NOW())
                      WHERE id = %s
                      """, (item_id,), commit=True)

        # 记录操作日志
        execute_query(
            """INSERT INTO operation_logs (user_id, action, table_name, record_id, ip_address)
               VALUES (%s, %s, %s, %s, %s)""",
            (session['user_id'], 'delete', 'lost_items', item_id, request.remote_addr),
            commit=True
        )

        return jsonify({'success': True})


# ==================== 安检系统 API ====================
@app.route('/api/scan', methods=['POST'])
@login_required
def scan():
    data = request.get_json()
    boarding_pass_code = data.get('boardingPassCode', '').strip()
    lane = data.get('lane', 'A')

    if not boarding_pass_code:
        return jsonify({'success': False, 'message': '请输入登机牌代码'}), 400

    # 查找乘客
    passenger = execute_query("""
                              SELECT p.*, f.flight_number, f.departure_time
                              FROM passengers p
                                       JOIN flights f ON p.flight_id = f.id
                              WHERE p.passenger_code = %s
                              """, (boarding_pass_code,), fetch_one=True)

    if not passenger:
        # 记录失败日志
        execute_query("""
                      INSERT INTO security_logs (lane, check_method, result, notes)
                      VALUES (%s, %s, %s, %s)
                      """, (lane, 'Scan', 'Failed', f'无效登机牌: {boarding_pass_code}'), commit=True)

        return jsonify({'success': False, 'message': '登机牌无效'}), 404

    if passenger['security_status']:
        return jsonify({
            'success': True,
            'already': True,
            'passenger': {
                'name': f"{passenger['first_name']} {passenger['last_name']}",
                'flight': passenger['flight_number']
            }
        })

    # 更新安检状态
    execute_query(
        "UPDATE passengers SET security_status = TRUE WHERE id = %s",
        (passenger['id'],),
        commit=True
    )

    # 记录安检日志
    execute_query("""
                  INSERT INTO security_logs (passenger_id, lane, check_method, result)
                  VALUES (%s, %s, %s, %s)
                  """, (passenger['id'], lane, 'Scan', 'Verified'), commit=True)

    return jsonify({
        'success': True,
        'passenger': {
            'name': f"{passenger['first_name']} {passenger['last_name']}",
            'flight': passenger['flight_number'],
            'seat': passenger['seat_number']
        }
    })


@app.route('/api/security/logs')
@login_required
def security_logs():
    logs = execute_query("""
                         SELECT sl.*,
                                CONCAT(p.first_name, ' ', p.last_name) as passenger_name,
                                p.passport_number,
                                f.flight_number
                         FROM security_logs sl
                                  LEFT JOIN passengers p ON sl.passenger_id = p.id
                                  LEFT JOIN flights f ON p.flight_id = f.id
                         ORDER BY sl.checked_time DESC LIMIT 50
                         """, fetch_all=True)

    # 格式化时间
    for log in logs or []:
        if log['checked_time']:
            log['checked_time'] = log['checked_time'].strftime('%H:%M:%S')

    return jsonify(logs or [])


# ==================== 仪表板统计 API ====================
@app.route('/api/dashboard/stats')
@login_required
def dashboard_stats():
    # 航班统计
    flight_stats = execute_query("""
                                 SELECT COUNT(*)                                              as total_flights,
                                        SUM(CASE WHEN status = 'Boarding' THEN 1 ELSE 0 END)  as boarding,
                                        SUM(CASE WHEN status = 'Delayed' THEN 1 ELSE 0 END)   as delayed,
                                        SUM(CASE WHEN status = 'Cancelled' THEN 1 ELSE 0 END) as cancelled,
                                        SUM(CASE WHEN departure_time BETWEEN NOW() AND NOW() + INTERVAL 2 HOUR THEN 1
                                            ELSE 0 END)                                       as upcoming
                                 FROM flights
                                 WHERE DATE (departure_time) = CURDATE()
                                 """, fetch_one=True)

    # 乘客统计
    passenger_stats = execute_query("""
                                    SELECT COUNT(*)             as total_passengers,
                                           SUM(checkin_status)  as checked_in,
                                           SUM(security_status) as security_cleared
                                    FROM passengers p
                                             JOIN flights f ON p.flight_id = f.id
                                    WHERE DATE (f.departure_time) = CURDATE()
                                    """, fetch_one=True)

    # 行李统计
    baggage_stats = execute_query("""
                                  SELECT COUNT(*)                                                      as total_bags,
                                         SUM(CASE WHEN status = 'Loaded' THEN 1 ELSE 0 END)            as loaded,
                                         SUM(CASE WHEN status = 'Lost' THEN 1 ELSE 0 END)              as lost,
                                         SUM(CASE WHEN screening_status = 'Pending' THEN 1 ELSE 0 END) as pending_screening
                                  FROM baggage b
                                           JOIN flights f ON b.flight_id = f.id
                                  WHERE DATE (f.departure_time) = CURDATE()
                                  """, fetch_one=True)

    return jsonify({
        'flights': flight_stats or {},
        'passengers': passenger_stats or {},
        'baggage': baggage_stats or {}
    })


# ==================== 页面路由（添加登录保护）====================
@app.route('/')
@login_required
def index():
    return render_template('index.html')


@app.route('/flight')
@login_required
def flight():
    return render_template('flight.html')


@app.route('/lostfound')
@login_required
def lostfound():
    return render_template('lostfound.html')


@app.route('/checkin')
@login_required
def checkin():
    return render_template('checkin.html')


@app.route('/gate')
@login_required
def gate():
    return render_template('gate.html')


@app.route('/flightadmin')
@login_required
def flight_admin():
    return render_template('flightadmin.html')


@app.route('/security')
@login_required
def security():
    return render_template('security.html')


@app.route('/baggage')
@login_required
def baggage():
    return render_template('baggage.html')


# ==================== 启动应用 ====================
if __name__ == '__main__':
    print("\n🚀 机场管理系统已启动（MySQL 集成版）")
    print("   主页面 → http://127.0.0.1:5000")
    print("   登录页面 → http://127.0.0.1:5000/login")
    print("   默认账号:")
    print("     - 管理员: admin / admin123")
    print("     - 员工: staff / staff123")
    print("     - 经理: manager / manager123\n")

    # 检查数据库连接
    try:
        connection = get_db_connection()
        if connection and connection.is_connected():
            print("✅ MySQL 数据库连接成功")
            connection.close()
        else:
            print("❌ 无法连接到 MySQL 数据库")
            print("请确保 MySQL 服务正在运行，并检查 config.py 中的配置")
    except Error as e:
        print(f"❌ 数据库连接错误: {e}")
        print("请先运行 init_db.py 初始化数据库")

    app.run(host='127.0.0.1', port=5000, debug=True)