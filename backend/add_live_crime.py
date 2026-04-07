import requests
import time

print("Waiting 10 seconds for the browser agent to fully load and focus on Chennai...")
time.sleep(10)

print("Injecting 15 High-Risk Robbery FIRs into T.Nagar Zone...")
for _ in range(15):
    try:
        res = requests.post("http://127.0.0.1:5000/add-crime", json={
            "district": "Chennai",
            "latitude": 13.0427, # Exactly inside T.Nagar Hex Polygon
            "longitude": 80.2407,
            "crime_type": "Robbery",
            "ipc_section": "IPC-LIVE"
        })
    except:
        pass
    time.sleep(0.3)
print("Simulated injection complete.")
