from flask import Flask, request, jsonify
from flask_cors import CORS
from database import init_db, generate_dummy_data, get_db_connection, DISTRICTS
from model import train_model, predict_risk
import datetime
import os
import json
import math
import pandas as pd
import pickle

app = Flask(__name__)
CORS(app)

# --- Load ML model ONCE at startup, not per request ---
_ML_MODEL = None
_DIST_ENCODER = None
_CRIME_ENCODER = None

try:
    _base = os.path.dirname(__file__)
    with open(os.path.join(_base, 'crime_model.pkl'), 'rb') as f: _ML_MODEL = pickle.load(f)
    with open(os.path.join(_base, 'district_encoder.pkl'), 'rb') as f: _DIST_ENCODER = pickle.load(f)
    with open(os.path.join(_base, 'crime_encoder.pkl'), 'rb') as f: _CRIME_ENCODER = pickle.load(f)
    print("ML Model loaded at startup.")
except Exception as e:
    print("ML startup load failed:", e)

@app.route('/test', methods=['GET'])
def test():
    return jsonify({"status": "Flask API running on Tamil Nadu System"})

@app.route('/api/register', methods=['POST'])
def register():
    data = request.json
    name = data.get('name')
    email = data.get('email')
    password = data.get('password')
    face_base64 = data.get('faceImage', '')

    if not name or not email or not password:
        return jsonify({"success": False, "message": "Missing fields"}), 400

    conn = get_db_connection()
    c = conn.cursor()
    try:
        c.execute('INSERT INTO users (name, email, password, face_base64) VALUES (?, ?, ?, ?)', 
                  (name, email, password, face_base64))
        conn.commit()
    except sqlite3.IntegrityError:
        conn.close()
        return jsonify({"success": False, "message": "Email already exists"}), 400
    conn.close()
    return jsonify({"success": True, "message": "Registration successful"}), 201

@app.route('/api/login', methods=['POST'])
def login():
    data = request.json
    email = data.get('email')
    password = data.get('password')
    face_base64 = data.get('faceImage', '')

    conn = get_db_connection()
    c = conn.cursor()
    user = c.execute('SELECT * FROM users WHERE email = ? AND password = ?', (email, password)).fetchone()
    conn.close()

    if user:
        # Mock face check - in a real app, you would use opencv/dlib to compare face_base64 with user['face_base64']
        if not face_base64:
             return jsonify({"success": False, "message": "Face authentication required"}), 400
        return jsonify({"success": True, "user": {"id": user['id'], "name": user['name'], "email": user['email']}})
    else:
        return jsonify({"success": False, "message": "Invalid credentials"}), 401

@app.route('/districts', methods=['GET'])
def get_districts():
    return jsonify(list(DISTRICTS.keys()))

@app.route('/geojson', methods=['GET'])
def get_geojson():
    with open('geojson_data.json', 'r') as f:
        data = json.load(f)
    return jsonify(data)

@app.route('/zone-analytics', methods=['GET'])
def get_zone_analytics():
    district = request.args.get('district', 'All')
    crime_type = request.args.get('crime_type', 'All')
    time_range = request.args.get('time_range', 'All')
    
    conn = get_db_connection()
    query = "SELECT * FROM crimes WHERE 1=1"
    params = []
    
    if district != 'All':
        query += " AND LOWER(district) = LOWER(?)"
        params.append(district)
    
    if crime_type != 'All':
        query += " AND crime_type = ?"
        params.append(crime_type)
        
    df = pd.read_sql_query(query, conn, params=params)
    conn.close()
    
    if time_range != 'All' and not df.empty:
        df['date_time'] = pd.to_datetime(df['date_time'])
        if time_range == 'Day':
            df = df[(df['date_time'].dt.hour >= 6) & (df['date_time'].dt.hour < 18)]
        elif time_range == 'Night':
            df = df[(df['date_time'].dt.hour >= 18) | (df['date_time'].dt.hour < 6)]
            
    with open('geojson_data.json', 'r') as f:
        geo_data = json.load(f)
        
    zones = geo_data['zones']['features']
    analytics = {}
    
    for z in zones:
        props = z['properties']
        z_id = props['id']
        z_lat = props['center_lat']
        z_lng = props['center_lng']
        z_rad = props['radius']
        
        count = 0
        dominant = "None"
        risk = "Low"
        
        if not df.empty:
            z_crimes = df[((df['latitude'] - z_lat)**2 + (df['longitude'] - z_lng)**2) <= z_rad**2]
            count = len(z_crimes)
            if count > 0:
                dominant = z_crimes['crime_type'].mode()[0]
                
            if count >= 8: risk = "High"
            elif count >= 3: risk = "Medium"
            
        analytics[z_id] = {
            "count": int(count),
            "dominant_crime": dominant,
            "risk": risk
        }
        
    return jsonify(analytics)

@app.route('/api/add-fir', methods=['POST'])
@app.route('/add-crime', methods=['POST'])
def add_crime():
    data = request.json
    district = data.get('district')
    
    if district not in DISTRICTS.keys():
        return jsonify({"error": "Invalid Tamil Nadu District."}), 400
        
    lat = data.get('latitude', DISTRICTS[district]['lat'])
    lng = data.get('longitude', DISTRICTS[district]['lng'])
    crime_type = data.get('crime_type', 'Other')
    ipc = data.get('ipc_section', 'Unknown')
    dt_str = data.get('date_time', datetime.datetime.now().isoformat())
    
    conn = get_db_connection()
    c = conn.cursor()
    c.execute('''
        INSERT INTO crimes (district, latitude, longitude, crime_type, ipc_section, date_time)
        VALUES (?, ?, ?, ?, ?, ?)
    ''', (district, lat, lng, crime_type, ipc, dt_str))
    conn.commit()
    inserted_id = c.lastrowid
    conn.close()
    
    return jsonify({"message": "Crime added successfully", "id": inserted_id}), 201

@app.route('/api/fir-records', methods=['GET'])
def fir_records_alias():
    return get_crime_data()

@app.route('/api/crime-data', methods=['GET'])
@app.route('/crime-data', methods=['GET'])
def get_crime_data():
    district_filter = request.args.get('district')
    crime_filter = request.args.get('crime_type')
    time_filter = request.args.get('time_range')
    
    query = "SELECT * FROM crimes WHERE 1=1"
    params = []
    
    if district_filter and district_filter != 'All':
        query += " AND district = ?"
        params.append(district_filter)
        
    if crime_filter and crime_filter != 'All':
        query += " AND crime_type = ?"
        params.append(crime_filter)
        
    # Limit: 200 for district (ML scoring), 500 for global view
    limit = 200 if (district_filter and district_filter != 'All') else 500
    query += f" ORDER BY date_time DESC LIMIT {limit}"
        
    conn = get_db_connection()
    df = conn.execute(query, params).fetchall()
    conn.close()
    
    results = [dict(row) for row in df]

    # --- VECTORIZED batch risk scoring (single predict_proba call) ---
    if district_filter and district_filter != 'All' and _ML_MODEL and _DIST_ENCODER and _CRIME_ENCODER:
        try:
            import numpy as np
            d_encs = _DIST_ENCODER.transform([r['district'] for r in results])
            c_encs = _CRIME_ENCODER.transform([r['crime_type'] for r in results])
            hours  = [datetime.datetime.fromisoformat(r['date_time']).hour for r in results]
            X = np.column_stack([d_encs, hours, c_encs])
            probas = _ML_MODEL.predict_proba(X)              # single batch call
            classes = _ML_MODEL.classes_
            hi_idx  = list(classes).index(2) if 2 in classes else -1
            med_idx = list(classes).index(1) if 1 in classes else -1
            for i, r in enumerate(results):
                score = 0.0
                if hi_idx  >= 0: score += probas[i][hi_idx]
                if med_idx >= 0: score += probas[i][med_idx] * 0.45
                r['risk_score'] = round(float(score), 2)
        except Exception as e:
            print("Batch risk error:", e)
            for r in results:
                r['risk_score'] = 0.5

    if time_filter and time_filter != 'All':
        filtered_results = []
        for r in results:
            try:
                hour = datetime.datetime.fromisoformat(r['date_time']).hour
                is_day = 6 <= hour < 18
                if time_filter == 'Day' and is_day:
                    filtered_results.append(r)
                elif time_filter == 'Night' and not is_day:
                    filtered_results.append(r)
            except:
                pass
        results = filtered_results

    return jsonify(results)

@app.route('/predict', methods=['POST'])
def predict():
    data = request.json
    district = data.get('district')
    hour = data.get('hour')
    crime_type = data.get('crime_type')
    
    if not all([district, hour is not None, crime_type]):
        return jsonify({"error": "Missing parameters"}), 400
        
    # Strictly return the output from the retrained cohesive ML logic
    risk = predict_risk(district, int(hour), crime_type)
        
    return jsonify({"risk_level": risk})

def nearest_neighbor(targets):
    if not targets: return []
    route = [targets.pop(0)]
    while targets:
        last = route[-1]
        nearest = min(targets, key=lambda t: (t['lat']-last['lat'])**2 + (t['lng']-last['lng'])**2)
        route.append(nearest)
        targets.remove(nearest)
    return route

@app.route('/api/alerts', methods=['GET'])
def api_alerts():
    conn = get_db_connection()
    # Fetch crimes in last 4 hours
    four_dt = (datetime.datetime.now() - datetime.timedelta(hours=4)).isoformat()
    query = "SELECT * FROM crimes WHERE date_time >= ?"
    df = pd.read_sql_query(query, conn, params=[four_dt])
    conn.close()

    alerts = []
    if df.empty:
        return jsonify({"alerts": alerts})
        
    df['date_time'] = pd.to_datetime(df['date_time'])
    now = datetime.datetime.now()
    two_hours_ago = now - datetime.timedelta(hours=2)
    
    with open('geojson_data.json', 'r') as f:
        geo_data = json.load(f)
    zones = geo_data['zones']['features']
    
    def get_zone_info(lat, lng):
        for z in zones:
            props = z['properties']
            z_lat, z_lng, z_rad = props['center_lat'], props['center_lng'], props['radius']
            if ((lat - z_lat)**2 + (lng - z_lng)**2) <= z_rad**2:
                return props['name'], z_lat, z_lng
        return "Unknown Area", lat, lng
        
    zone_tuples = df.apply(lambda row: get_zone_info(row['latitude'], row['longitude']), axis=1)
    df['area'] = [x[0] for x in zone_tuples]
    df['area_lat'] = [x[1] for x in zone_tuples]
    df['area_lng'] = [x[2] for x in zone_tuples]
    
    current_df = df[df['date_time'] >= two_hours_ago]
    previous_df = df[df['date_time'] < two_hours_ago]
    
    curr_counts = current_df.groupby(['district', 'area', 'crime_type', 'area_lat', 'area_lng']).size().reset_index(name='current_count')
    prev_counts = previous_df.groupby(['district', 'area', 'crime_type', 'area_lat', 'area_lng']).size().reset_index(name='previous_count')
    
    merged = pd.merge(curr_counts, prev_counts, on=['district', 'area', 'crime_type', 'area_lat', 'area_lng'], how='outer').fillna(0)
    
    for _, row in merged.iterrows():
        prev = row['previous_count']
        curr = row['current_count']
        
        if prev > 0:
            ratio = (curr - prev) / prev
            if ratio > 0.5:
                level = "HIGH" if ratio > 1.0 else "MEDIUM"
                alerts.append({
                    "id": f"{row['district']}-{row['area']}-{row['crime_type']}",
                    "district": row['district'],
                    "area": row['area'],
                    "crime_type": row['crime_type'],
                    "increase": f"{int(ratio * 100)}%",
                    "level": level,
                    "lat": row['area_lat'],
                    "lng": row['area_lng']
                })

    return jsonify({"alerts": alerts})

@app.route('/api/patrol-route', methods=['GET'])
def get_patrol_route():
    district = request.args.get('district', 'All')
    crime_type = request.args.get('crime_type', 'All')
    time_range = request.args.get('time_range', 'All')
    
    conn = get_db_connection()
    query = "SELECT * FROM crimes WHERE 1=1"
    params = []
    if district != 'All':
        query += " AND LOWER(district) = LOWER(?)"
        params.append(district)
    if crime_type != 'All':
        query += " AND crime_type = ?"
        params.append(crime_type)
        
    df = pd.read_sql_query(query, conn, params=params)
    conn.close()

    if time_range != 'All' and not df.empty:
        df['date_time'] = pd.to_datetime(df['date_time'])
        if time_range == 'Day':
            df = df[(df['date_time'].dt.hour >= 6) & (df['date_time'].dt.hour < 18)]
        elif time_range == 'Night':
            df = df[(df['date_time'].dt.hour >= 18) | (df['date_time'].dt.hour < 6)]
            
    with open('geojson_data.json', 'r') as f:
        geo_data = json.load(f)
        
    zones = geo_data['zones']['features']
    targets = []
    
    for z in zones:
        props = z['properties']
        if district != 'All' and props['district'].lower() != district.lower():
            continue
            
        z_lat, z_lng, z_rad = props['center_lat'], props['center_lng'], props['radius']
        count = 0
        if not df.empty:
            z_crimes = df[((df['latitude'] - z_lat)**2 + (df['longitude'] - z_lng)**2) <= z_rad**2]
            count = len(z_crimes)
            
        if count >= 3:
            targets.append({
                "lat": z_lat,
                "lng": z_lng,
                "name": props['name'],
                "risk": "High" if count >= 8 else "Medium"
            })
            
    if not targets:
        return jsonify([])
        
    targets.sort(key=lambda x: 0 if x['risk'] == 'High' else 1)
    ordered_route = nearest_neighbor(targets)
    return jsonify(ordered_route)

@app.route('/hotspots', methods=['GET'])
def get_hotspots():
    conn = get_db_connection()
    rows = conn.execute("SELECT district, COUNT(*) as count FROM crimes GROUP BY district ORDER BY count DESC").fetchall()
    conn.close()
    
    if not rows:
        return jsonify([])
        
    max_crimes = rows[0]['count']
    
    hotspots = []
    for r in rows:
        d = r['district']
        c = r['count']
        
        severity = "Low"
        if c > (max_crimes * 0.7):
            severity = "High"
        elif c > (max_crimes * 0.3):
            severity = "Medium"
            
        hotspots.append({
            "district": d,
            "count": c,
            "severity": severity,
            "latitude": DISTRICTS[d]['lat'],
            "longitude": DISTRICTS[d]['lng']
        })
        
    return jsonify(hotspots)

@app.route('/api/district-analytics', methods=['GET'])
def district_analytics():
    district = request.args.get('district', 'All')
    
    conn = get_db_connection()
    
    if district and district != 'All':
        rows = conn.execute("SELECT * FROM crimes WHERE district = ?", (district,)).fetchall()
    else:
        rows = conn.execute("SELECT * FROM crimes").fetchall()
    
    conn.close()
    
    if not rows:
        return jsonify({'error': 'No data found'}), 404
    
    records = [dict(r) for r in rows]
    
    # 1. Crime type distribution
    crime_counts = {}
    for r in records:
        ct = r['crime_type']
        crime_counts[ct] = crime_counts.get(ct, 0) + 1
    crime_type_data = [{'name': k, 'value': v} for k, v in sorted(crime_counts.items(), key=lambda x: -x[1])]
    
    # 2. Daily trend (last 30 days)
    from collections import defaultdict
    daily = defaultdict(int)
    for r in records:
        try:
            date_str = r['date_time'][:10]  # YYYY-MM-DD
            daily[date_str] += 1
        except: pass
    daily_data = [{'date': k, 'count': v} for k, v in sorted(daily.items())][-30:]
    
    # 3. Hourly distribution
    hourly = defaultdict(int)
    for r in records:
        try:
            hour = datetime.datetime.fromisoformat(r['date_time']).hour
            hourly[hour] += 1
        except: pass
    hourly_data = [{'hour': str(h), 'count': hourly[h]} for h in range(24)]
    
    # 4. Risk level using ML model (batch)
    risk_dist = {'HIGH': 0, 'MEDIUM': 0, 'LOW': 0}
    if _ML_MODEL and _DIST_ENCODER and _CRIME_ENCODER:
        try:
            import numpy as np
            # Filter to encodable records
            valid = []
            for r in records:
                try:
                    _DIST_ENCODER.transform([r['district']])
                    _CRIME_ENCODER.transform([r['crime_type']])
                    valid.append(r)
                except: pass
            if valid:
                d_encs = _DIST_ENCODER.transform([r['district'] for r in valid])
                c_encs = _CRIME_ENCODER.transform([r['crime_type'] for r in valid])
                hours  = [datetime.datetime.fromisoformat(r['date_time']).hour for r in valid]
                X = np.column_stack([d_encs, hours, c_encs])
                probas = _ML_MODEL.predict_proba(X)
                classes = list(_ML_MODEL.classes_)
                hi_idx  = classes.index(2) if 2 in classes else -1
                med_idx = classes.index(1) if 1 in classes else -1
                for proba in probas:
                    score = 0.0
                    if hi_idx  >= 0: score += proba[hi_idx]
                    if med_idx >= 0: score += proba[med_idx] * 0.45
                    if score > 0.7:   risk_dist['HIGH']   += 1
                    elif score > 0.4: risk_dist['MEDIUM'] += 1
                    else:             risk_dist['LOW']    += 1
        except Exception as e:
            print("Analytics risk error:", e)
    
    risk_data = [{'name': k, 'value': v} for k, v in risk_dist.items() if v > 0]
    
    # 5. District breakdown (for All mode)
    district_counts = defaultdict(int)
    for r in records:
        district_counts[r['district']] += 1
    district_data = sorted([{'district': k, 'count': v} for k, v in district_counts.items()], key=lambda x: -x['count'])[:15]
    
    return jsonify({
        'district': district,
        'total': len(records),
        'crime_type_data': crime_type_data,
        'daily_data': daily_data,
        'hourly_data': hourly_data,
        'risk_data': risk_data,
        'district_data': district_data,
    })

if __name__ == '__main__':

    print("Initializing Database...")
    init_db()
    generate_dummy_data()
    
    if not os.path.exists('crime_model.pkl'):
        print("Training ML Model...")
        train_model()
        
    print("Starting Flask Server...")
    app.run(host='0.0.0.0', port=5000, debug=True)
