import json
import math
import random
import os

with open('districts.json', 'r') as f:
    DISTRICTS = json.load(f)

# Hardcoded Chennai Zones offsets (rough approximations around base lat/lng)
CHENNAI_ZONES = [
    {"name": "T.Nagar Zone", "station": "T.Nagar Police Station", "lat_off": -0.04, "lng_off": -0.03},
    {"name": "Sowcarpet Zone", "station": "Sowcarpet Police Station", "lat_off": 0.02, "lng_off": 0.01},
    {"name": "Adyar Zone", "station": "Adyar Police Station", "lat_off": -0.06, "lng_off": 0.02},
    {"name": "Mylapore Zone", "station": "Mylapore Police Station", "lat_off": -0.03, "lng_off": 0.03},
    {"name": "Anna Nagar Zone", "station": "Anna Nagar Police Station", "lat_off": 0.01, "lng_off": -0.05},
]

GENERIC_ZONES = [
    {"name": "Central Zone", "station": "Central Station", "lat_off": 0.0, "lng_off": 0.0},
    {"name": "North Zone", "station": "North Station", "lat_off": 0.08, "lng_off": 0.0},
    {"name": "South Zone", "station": "South Station", "lat_off": -0.08, "lng_off": 0.0},
    {"name": "East Zone", "station": "East Station", "lat_off": 0.0, "lng_off": 0.08},
    {"name": "West Zone", "station": "West Station", "lat_off": 0.0, "lng_off": -0.08},
]

def generate_polygon(center_lat, center_lng, radius):
    # Generates a smooth perfect circle (32 points) instead of a rough hexagon
    points = []
    for i in range(32):
        angle = math.pi * 2 * i / 32
        lat = center_lat + radius * math.cos(angle)
        lng = center_lng + radius * math.sin(angle)
        points.append([lng, lat]) # GeoJSON uses [lng, lat]
    points.append(points[0]) # close polygon
    return [points]

def generate_geojson():
    zones_features = []
    stations_features = []
    streets_features = []
    
    zone_id_counter = 1

    for dist_name, coords in DISTRICTS.items():
        base_lat = coords['lat']
        base_lng = coords['lng']
        
        zone_definitions = CHENNAI_ZONES if dist_name == 'Chennai' else GENERIC_ZONES
        
        for zdef in zone_definitions:
            z_lat = base_lat + zdef['lat_off']
            z_lng = base_lng + zdef['lng_off']
            z_rad = 0.035 if dist_name == 'Chennai' else 0.06
            
            zone_id = f"Z-{zone_id_counter}"
            zone_name = zdef['name'] if dist_name == 'Chennai' else f"{dist_name} {zdef['name']}"
            station_name = zdef['station'] if dist_name == 'Chennai' else f"{dist_name} {zdef['station']}"
            
            # Zone Polygon
            zones_features.append({
                "type": "Feature",
                "properties": {
                    "id": zone_id,
                    "district": dist_name,
                    "name": zone_name,
                    "station": station_name,
                    "center_lat": z_lat,
                    "center_lng": z_lng,
                    "radius": z_rad
                },
                "geometry": {
                    "type": "Polygon",
                    "coordinates": generate_polygon(z_lat, z_lng, z_rad)
                }
            })
            
            # Police Station Point
            stations_features.append({
                "type": "Feature",
                "properties": {
                    "zone_id": zone_id,
                    "name": station_name
                },
                "geometry": {
                    "type": "Point",
                    "coordinates": [z_lng, z_lat]
                }
            })
            
            # Simulated Streets (2 crossing lines per zone)
            st_len = z_rad * 0.8
            streets_features.append({
                "type": "Feature",
                "properties": {"zone_id": zone_id},
                "geometry": {
                    "type": "LineString",
                    "coordinates": [
                        [z_lng - st_len, z_lat - st_len],
                        [z_lng + st_len, z_lat + st_len]
                    ]
                }
            })
            streets_features.append({
                "type": "Feature",
                "properties": {"zone_id": zone_id},
                "geometry": {
                    "type": "LineString",
                    "coordinates": [
                        [z_lng - st_len, z_lat + st_len],
                        [z_lng + st_len, z_lat - st_len]
                    ]
                }
            })
            zone_id_counter += 1

    district_features = []
    for dist_name, coords in DISTRICTS.items():
        base_lat = coords['lat']
        base_lng = coords['lng']
        # Massive 30km radius radar boundary for isolated district UI highlight
        dist_rad = 0.25 
        district_features.append({
             "type": "Feature",
             "properties": {"name": dist_name},
             "geometry": {
                  "type": "Polygon",
                  "coordinates": generate_polygon(base_lat, base_lng, dist_rad)
             }
        })

    with open('geojson_data.json', 'w') as f:
        json.dump({
            "districts": {"type": "FeatureCollection", "features": district_features},
            "zones": {"type": "FeatureCollection", "features": zones_features},
            "stations": {"type": "FeatureCollection", "features": stations_features},
            "streets": {"type": "FeatureCollection", "features": streets_features}
        }, f)
    print("Generated GeoJSON successfully.")

if __name__ == "__main__":
    generate_geojson()
