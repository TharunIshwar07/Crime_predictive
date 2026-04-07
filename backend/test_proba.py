import pickle
import datetime
import traceback
import sys

print("Loading...")
try:
    with open('crime_model.pkl', 'rb') as f: ml_model = pickle.load(f)
    print("Model loaded.")
    with open('district_encoder.pkl', 'rb') as f: dist_encoder = pickle.load(f)
    print("Dist loaded.")
    with open('crime_encoder.pkl', 'rb') as f: crime_encoder = pickle.load(f)
    print("Crime loaded.")
    
    r = {'district': 'Madurai', 'crime_type': 'Assault', 'date_time': '2026-03-06T03:42:54.305937'}
    d_enc = dist_encoder.transform([r['district']])[0]
    c_enc = crime_encoder.transform([r['crime_type']])[0]
    hour = datetime.datetime.fromisoformat(r['date_time']).hour
    
    proba = ml_model.predict_proba([[d_enc, hour, c_enc]])[0]
    r_score = 0.0
    for i, cls in enumerate(ml_model.classes_):
        if cls == 2: r_score += proba[i]
        elif cls == 1: r_score += (proba[i] * 0.45)
    print("SUCCESS:", round(r_score, 2))
except Exception as e:
    traceback.print_exc()
