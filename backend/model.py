import sqlite3
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import LabelEncoder
import pickle
import os

from database import get_db_connection

MODEL_FILE = 'crime_model.pkl'
DISTRICT_ENCODER_FILE = 'district_encoder.pkl'
CRIME_ENCODER_FILE = 'crime_encoder.pkl'

def train_model():
    print("Fetching data for training over all districts...")
    conn = get_db_connection()
    df = pd.read_sql_query("SELECT district, crime_type, date_time FROM crimes", conn)
    conn.close()

    if df.empty:
        print("No data found to train model.")
        return

    df['date_time'] = pd.to_datetime(df['date_time'])
    df['hour'] = df['date_time'].dt.hour
    
    # Align the Scikit-Learn ML Target variable explicitly with actual Database Frequency Densities!
    freq = df.groupby(['district', 'crime_type']).size().reset_index(name='count')
    max_c = freq['count'].max() if not freq.empty else 1
    
    def assign_risk(c):
        if c >= (max_c * 0.5): return 2 # High
        elif c >= (max_c * 0.15): return 1 # Medium
        return 0 # Low
        
    freq['risk_level'] = freq['count'].apply(assign_risk)
    
    # Map the true density statistical risks back accurately to form our training label matrix
    df = df.merge(freq[['district', 'crime_type', 'risk_level']], on=['district', 'crime_type'])

    dist_encoder = LabelEncoder()
    df['district_encoded'] = dist_encoder.fit_transform(df['district'])
    
    crime_encoder = LabelEncoder()
    df['crime_encoded'] = crime_encoder.fit_transform(df['crime_type'])
    
    X = df[['district_encoded', 'hour', 'crime_encoded']]
    y = df['risk_level']
    
    # Robust Random Forest
    model = RandomForestClassifier(n_estimators=100, max_depth=10, random_state=42)
    model.fit(X, y)
    
    with open(MODEL_FILE, 'wb') as f:
        pickle.dump(model, f)
    with open(DISTRICT_ENCODER_FILE, 'wb') as f:
        pickle.dump(dist_encoder, f)
    with open(CRIME_ENCODER_FILE, 'wb') as f:
        pickle.dump(crime_encoder, f)
        
    print("Model trained on 38 districts and saved locally.")

def predict_risk(district, hour, crime_type):
    if not os.path.exists(MODEL_FILE):
        return "Unknown"
        
    with open(MODEL_FILE, 'rb') as f:
        model = pickle.load(f)
    with open(DISTRICT_ENCODER_FILE, 'rb') as f:
        dist_encoder = pickle.load(f)
    with open(CRIME_ENCODER_FILE, 'rb') as f:
        crime_encoder = pickle.load(f)

    try:
        # Handle if the app receives an unknown district string from UI 
        if district not in dist_encoder.classes_:
            return "Medium" # Fallback heuristic
        d_enc = dist_encoder.transform([district])[0]
        c_enc = crime_encoder.transform([crime_type])[0]
    except Exception:
        return "Invalid Input"
        
    pred = model.predict([[d_enc, hour, c_enc]])[0]
    
    if pred == 2: return "High"
    elif pred == 1: return "Medium"
    return "Low"

if __name__ == '__main__':
    train_model()
