import urllib.request
import urllib.parse
import json
import time

districts = [
    "Ariyalur", "Chengalpattu", "Chennai", "Coimbatore", "Cuddalore", "Dharmapuri", "Dindigul", "Erode", "Kallakurichi", "Kanchipuram", "Kanniyakumari", "Karur", "Krishnagiri", "Madurai", "Mayiladuthurai", "Nagapattinam", "Namakkal", "Nilgiris", "Perambalur", "Pudukkottai", "Ramanathapuram", "Ranipet", "Salem", "Sivaganga", "Tenkasi", "Thanjavur", "Theni", "Thoothukudi", "Tiruchirappalli", "Tirunelveli", "Tirupattur", "Tiruppur", "Tiruvallur", "Tiruvannamalai", "Tiruvarur", "Vellore", "Viluppuram", "Virudhunagar"
]

res_dict = {}
for d in districts:
    print(f"Fetching {d}...")
    url = f"https://nominatim.openstreetmap.org/search?q={urllib.parse.quote(d + ' district, Tamil Nadu')}&format=json"
    req = urllib.request.Request(url, headers={'User-Agent': 'TestPoliceDashboard/1.0'})
    try:
        response = urllib.request.urlopen(req)
        data = json.loads(response.read())
        if data:
            res_dict[d] = {"lat": float(data[0]["lat"]), "lng": float(data[0]["lon"])}
            print(f"Success: {d}")
        else:
            print(f"Failed fallback for: {d}")
            res_dict[d] = {"lat": 11.0, "lng": 78.0}
    except Exception as e:
        print(f"Error for {d}: {e}")
        res_dict[d] = {"lat": 11.0, "lng": 78.0}
    time.sleep(1)  # Rate limiting

with open("districts.json", "w") as f:
    json.dump(res_dict, f, indent=2)
print("Saved districts.json successfully.")
