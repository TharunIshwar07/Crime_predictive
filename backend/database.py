import sqlite3
import random
import json
import os
from datetime import datetime, timedelta

DB_NAME = 'crimes.db'

# Dynamically load all 38 districts from JSON
with open('districts.json', 'r') as f:
    DISTRICTS = json.load(f)

CRIME_TYPES = ['Theft', 'Assault', 'Burglary', 'Vandalism', 'Cybercrime', 'Traffic Violation']

# Per-district land bounding boxes [lat_min, lat_max, lng_min, lng_max]
# Coastal eastern districts have a clamped lng_max to keep markers on land (not in Bay of Bengal)
DISTRICT_BOUNDS = {
    'Chennai':           [12.90, 13.23, 80.00, 80.28],
    'Kancheepuram':      [12.60, 12.95, 79.70, 80.10],
    'Chengalpattu':      [12.55, 12.80, 79.85, 80.15],
    'Villupuram':        [11.70, 12.10, 79.20, 79.70],
    'Cuddalore':         [11.50, 11.80, 79.20, 79.68],
    'Nagapattinam':      [10.60, 11.00, 79.55, 79.85],
    'Thiruvarur':        [10.65, 11.05, 79.35, 79.75],
    'Thanjavur':         [10.60, 11.00, 78.85, 79.40],
    'Pudukottai':        [10.10, 10.55, 78.50, 79.10],
    'Ramanathapuram':    [ 9.20,  9.65, 78.50, 79.15],
    'Thoothukudi':       [ 8.60,  8.95, 77.80, 78.30],
    'Tirunelveli':       [ 8.50,  9.00, 77.30, 77.90],
    'Kanyakumari':       [ 8.05,  8.40, 77.10, 77.55],
    'Pondicherry':       [11.75, 12.00, 79.60, 79.88],
    # Inland districts — generous bounds, no ocean risk
    'Coimbatore':        [10.80, 11.20, 76.70, 77.20],
    'Tiruchirappalli':   [10.60, 11.00, 78.30, 78.90],
    'Madurai':           [ 9.70, 10.20, 77.70, 78.30],
    'Salem':             [11.45, 11.85, 78.00, 78.50],
    'Erode':             [11.10, 11.60, 77.20, 77.80],
    'Tiruppur':          [11.00, 11.30, 77.10, 77.60],
    'Vellore':           [12.65, 13.00, 79.00, 79.40],
    'Tiruvannamalai':    [12.00, 12.50, 79.00, 79.50],
    'Krishnagiri':       [12.40, 12.80, 77.85, 78.35],
    'Dharmapuri':        [12.00, 12.50, 77.80, 78.30],
    'Namakkal':          [11.10, 11.50, 77.90, 78.40],
    'Karur':             [10.80, 11.20, 77.90, 78.40],
    'Perambalur':        [11.10, 11.50, 78.70, 79.10],
    'Ariyalur':          [11.05, 11.40, 79.00, 79.40],
    'Virudhunagar':      [ 9.40,  9.80, 77.55, 78.05],
    'Sivaganga':         [ 9.70, 10.10, 78.25, 78.75],
    'Dindigul':          [10.10, 10.55, 77.70, 78.20],
    'Theni':             [ 9.90, 10.30, 77.25, 77.75],
    'Tirupur':           [11.00, 11.30, 77.10, 77.60],
    'Nilgiris':          [11.20, 11.65, 76.55, 77.00],
    'Tirupattur':        [12.40, 12.80, 78.40, 78.90],
    'Ranipet':           [12.80, 13.10, 79.10, 79.50],
    'Tenkasi':           [ 8.85,  9.25, 77.20, 77.65],
    'Mayiladuthurai':    [11.00, 11.25, 79.50, 79.80],
}

def get_db_connection():
    conn = sqlite3.connect(DB_NAME)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db_connection()
    c = conn.cursor()
    c.execute('''
        CREATE TABLE IF NOT EXISTS crimes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            district TEXT,
            latitude REAL,
            longitude REAL,
            crime_type TEXT,
            ipc_section TEXT,
            date_time TEXT
        )
    ''')
    c.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            face_base64 TEXT
        )
    ''')
    conn.commit()
    conn.close()

def _clamp(val, lo, hi):
    return max(lo, min(hi, val))

def generate_dummy_data(count=500):
    conn = get_db_connection()
    c = conn.cursor()
    
    c.execute("SELECT COUNT(*) FROM crimes")
    if c.fetchone()[0] > 0:
        conn.close()
        return

    print("Generating Tamil Nadu Dummy Dataset for 38 districts...")
    
    records = []
    district_names = list(DISTRICTS.keys())
    
    district_specialties = {}
    for d in district_names:
        district_specialties[d] = random.choice(CRIME_TYPES)
    
    for i in range(count):
        dist = random.choice(district_names)
        if random.random() < 0.3:
            dist = random.choice(['Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Salem', 'Tirunelveli'])
            
        base_lat = DISTRICTS[dist]['lat']
        base_lng = DISTRICTS[dist]['lng']
        
        # Tight ±0.15° variance — stays well within each district
        raw_lat = base_lat + (random.random() - 0.5) * 0.30
        raw_lng = base_lng + (random.random() - 0.5) * 0.30

        # Clamp to per-district land bounding box if available
        if dist in DISTRICT_BOUNDS:
            b = DISTRICT_BOUNDS[dist]
            lat = _clamp(raw_lat, b[0], b[1])
            lng = _clamp(raw_lng, b[2], b[3])
        else:
            lat = raw_lat
            lng = raw_lng

        if random.random() < 0.6:
            ctype = district_specialties[dist]
        else:
            ctype = random.choice(CRIME_TYPES)
            
        ipc = f"IPC-{random.randint(300, 500)}"
        
        days_ago = random.randint(0, 30)
        hour = random.randint(0, 23)
        minute = random.randint(0, 59)
        
        dt = datetime.now() - timedelta(days=days_ago)
        dt = dt.replace(hour=hour, minute=minute)
        
        records.append((dist, lat, lng, ctype, ipc, dt.isoformat()))
        
    c.executemany('''
        INSERT INTO crimes (district, latitude, longitude, crime_type, ipc_section, date_time)
        VALUES (?, ?, ?, ?, ?, ?)
    ''', records)
    
    conn.commit()
    conn.close()
    print("Database populated with land-clamped coordinates.")

if __name__ == '__main__':
    init_db()
    generate_dummy_data()
