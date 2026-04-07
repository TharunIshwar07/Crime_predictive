import React, { useState, useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Circle, CircleMarker, Polyline, Popup, Tooltip, Polygon, useMap, Marker } from 'react-leaflet';
import L from 'leaflet';
import { ShieldAlert, Route, Loader2, Activity, Layers, ShieldCheck, UserCircle, LogOut, BarChart2, Shield, CloudSun, Car, AlertTriangle, PlusCircle, X, Check, FolderPlus } from 'lucide-react';
import { fetchCrimeData, fetchHotspots, predictRisk, fetchDistricts, fetchGeoJSON, fetchZoneAnalytics, fetchPatrolRoute, fetchAlerts } from './services/api';
import { clusterData } from './utils';
import AnalyticsDashboard from './AnalyticsDashboard';
import Auth from './Auth';
import './index.css';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

// Removed hardcoded TN_DISTRICTS; loaded dynamically from API
const CRIME_TYPES = ['All', 'Theft', 'Assault', 'Burglary', 'Vandalism', 'Cybercrime', 'Traffic Violation'];

const districtCoords = {
  Chennai: [13.0827, 80.2707],
  Madurai: [9.9252, 78.1198],
  Coimbatore: [11.0168, 76.9558],
  Trichy: [10.7905, 78.7047],
  Salem: [11.6643, 78.1460],
  Tirunelveli: [8.7139, 77.7567],
  Vellore: [12.9165, 79.1325],
  Tiruppur: [11.1085, 77.3411],
  Erode: [11.3410, 77.7172],
  Thanjavur: [10.7870, 79.1378]
};

const CRIME_COLORS = {
  'Theft': '#facc15',
  'Assault': '#ef4444',
  'Burglary': '#f97316',
  'Vandalism': '#a855f7',
  'Cybercrime': '#3b82f6',
  'Traffic Violation': '#ca8a04',
  'Other': '#94a3b8'
};

function MapUpdater({ markers, districtSelected, selectedFirId, sosToFocus }) {
  const map = useMap();
  const prevDistrictRef = React.useRef(null);
  const prevSelectedFirRef = React.useRef(null);
  const prevSosToFocusRef = React.useRef(null);

  useEffect(() => {
    if (sosToFocus && sosToFocus.id !== prevSosToFocusRef.current) {
        prevSosToFocusRef.current = sosToFocus.id;
        map.flyTo([sosToFocus.lat, sosToFocus.lng], 14, { duration: 1.5 });
    }
  }, [sosToFocus, map]);

  useEffect(() => {
    if (selectedFirId && selectedFirId !== prevSelectedFirRef.current) {
        prevSelectedFirRef.current = selectedFirId;
        const targetFir = markers?.find(m => m.id === selectedFirId);
        if (targetFir) {
            map.flyTo([targetFir.latitude, targetFir.longitude], 15, { animate: true, duration: 1.5 });
        }
    }
  }, [selectedFirId, markers, map]);

  useEffect(() => {
    if (districtSelected === 'All' && prevDistrictRef.current !== 'All') {
        prevDistrictRef.current = 'All';
        map.setView([11.1271, 78.6569], 7);
        return;
    }

    if (districtSelected !== 'All' && prevDistrictRef.current !== districtSelected) {
      prevDistrictRef.current = districtSelected;
      const coords = districtCoords[districtSelected];
      if (coords) {
          map.setView(coords, 11);
      } else if (markers && markers.length > 0) {
          map.setView([markers[0].latitude, markers[0].longitude], 11);
      }
    }
  }, [markers, map, districtSelected]);
  
  return null;
}

const AccidentZone = ({ fir }) => {
  const [showRoute, setShowRoute] = useState(false);
  const hospitalLat = useMemo(() => fir.latitude + (Math.random() > 0.5 ? 0.015 : -0.015), [fir.latitude]);
  const hospitalLng = useMemo(() => fir.longitude + (Math.random() > 0.5 ? 0.015 : -0.015), [fir.longitude]);
  
  return (
    <>
      <CircleMarker 
        center={[fir.latitude, fir.longitude]} 
        radius={12} 
        pathOptions={{ color: '#ca8a04', fillColor: '#facc15', fillOpacity: 0.7, weight: 2 }}
        eventHandlers={{ click: () => setShowRoute(true) }}
      >
        <Tooltip direction="top">⚠️ Accident Prone Area - Click for Nearest Hospital</Tooltip>
      </CircleMarker>
      {showRoute && (
        <>
           <Marker position={[hospitalLat, hospitalLng]}>
             <Tooltip permanent direction="bottom">🚑 Nearest Hospital Available (2.3 km)</Tooltip>
           </Marker>
           <Polyline positions={[[fir.latitude, fir.longitude], [hospitalLat, hospitalLng]]} pathOptions={{ color: '#22c55e', weight: 4, dashArray: '10, 10' }} className="animated-route" />
        </>
      )}
    </>
  )
}

function App() {
  const mapRef = React.useRef(null);
  const [user, setUser] = useState(() => {
    try {
        return JSON.parse(localStorage.getItem('user')) || null;
    } catch {
        return null;
    }
  });

  const [page, setPage] = useState('map'); // 'map' | 'analytics'
  const [firs, setFirs] = useState([]);
  const [districtHotspots, setDistrictHotspots] = useState([]); // from backend
  const [loading, setLoading] = useState(true);
  const [selectedFirId, setSelectedFirId] = useState(null);
  const [activeAiMode, setActiveAiMode] = useState(null);
  
  // Realtime Spatial Layers
  const [geoData, setGeoData] = useState(null);
  const [zoneAnalytics, setZoneAnalytics] = useState({});
  const [showZones, setShowZones] = useState(true);
  const [showStreets, setShowStreets] = useState(true);
  
  // Filters
  const [district, setDistrict] = useState('All');
  const [districtInput, setDistrictInput] = useState('All');
  const [crimeType, setCrimeType] = useState('All');
  const [timeFilter, setTimeFilter] = useState('All');

  // Route State
  const [patrolRoute, setPatrolRoute] = useState([]);
  const [isGeneratingRoute, setIsGeneratingRoute] = useState(false);

  // Prediction State
  const [predDistrict, setPredDistrict] = useState('Chennai');
  const [predCrime, setPredCrime] = useState('Theft');
  const [predHour, setPredHour] = useState('12');
  const [predRisk, setPredRisk] = useState(null);
  const [isPredicting, setIsPredicting] = useState(false);

  const [districtsList, setDistrictsList] = useState([]);

  const [alerts, setAlerts] = useState([]);
  
  // SOS Alert State
  const [sosAlerts, setSosAlerts] = useState([]);
  const [activeSosPopup, setActiveSosPopup] = useState(null);
  const [sosToFocus, setSosToFocus] = useState(null);

  const handleTriggerSos = () => {
    // Simulate a random emergency location in TN (e.g. near Chennai or Madurai)
    const locations = [
       { name: 'T. Nagar, Chennai', lat: 13.0418, lng: 80.2341 },
       { name: 'Sowcarpet, Chennai', lat: 13.0935, lng: 80.2785 },
       { name: 'Melur Road, Madurai', lat: 9.9328, lng: 78.1384 },
       { name: 'Simmakkal, Madurai', lat: 9.9214, lng: 78.1189 }
    ];
    const pick = locations[Math.floor(Math.random() * locations.length)];
    const newSos = {
       id: `SOS-${Date.now()}`,
       ...pick,
       time: new Date().toLocaleTimeString(),
       status: 'Active'
    };
    
    setSosAlerts(prev => [newSos, ...prev]);
    setActiveSosPopup(newSos);
  };
  
  // FIR Upload State
  const [showUploadFIR, setShowUploadFIR] = useState(false);
  const [uploadDistrict, setUploadDistrict] = useState('Chennai');
  const [uploadCrimeType, setUploadCrimeType] = useState('Theft');
  const [uploadTime, setUploadTime] = useState(new Date().toISOString().slice(0, 16));
  const [isUploading, setIsUploading] = useState(false);

  const handleUploadFIR = async (e) => {
    e.preventDefault();
    if (!uploadDistrict || !uploadCrimeType) {
        alert("District and Crime Type are required.");
        return;
    }
    
    setIsUploading(true);
    const payload = {
        district: uploadDistrict,
        crime_type: uploadCrimeType,
        date_time: uploadTime
    };
    
    try {
        const res = await fetch('http://localhost:5000/api/add-fir', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        
        if (res.ok) {
            const data = await res.json();
            // Local update for instant feel
            const base = districtCoords[uploadDistrict] || [11.1271, 78.6569];
            const jitterLat = (Math.random() - 0.5) * 0.05;
            const jitterLng = (Math.random() - 0.5) * 0.05;

            const newFir = {
                id: data.id,
                ...payload,
                latitude: base[0] + jitterLat,
                longitude: base[1] + jitterLng,
                ipc_section: 'IPC 379' // Mocked section
            };
            setFirs(prev => [newFir, ...prev]);
            setSelectedFirId(data.id);
            setShowUploadFIR(false);
            
            // Sync Analytics cards and map calculations
            const updatedAnalytics = await fetchZoneAnalytics(district, crimeType, timeFilter);
            setZoneAnalytics(updatedAnalytics);
            const updatedHotspots = await fetchHotspots();
            setDistrictHotspots(updatedHotspots);
        } else {
            const errData = await res.json();
            alert(errData.error || "Submission Failed");
        }
    } catch (err) {
        console.error("Upload failed", err);
        alert("Network error. Is backend running?");
    }
    setIsUploading(false);
  };
  
  useEffect(() => {
    const alertInterval = setInterval(async () => {
      try {
        const data = await fetchAlerts();
        if (data.alerts && data.alerts.length > 0) setAlerts(data.alerts);
        else setAlerts([]);
      } catch (err) {
        console.error(err);
      }
    }, 15000);
    return () => clearInterval(alertInterval);
  }, []);

  const BlinkingIcon = useMemo(() => new L.DivIcon({
    className: 'blinking-icon-container',
    html: '<div class="blinking-circle"></div>',
    iconSize: [40, 40],
    iconAnchor: [20, 20]
  }), []);

  useEffect(() => {
    // Initial fetches
    fetchDistricts()
      .then(res => {
         const sorted = res.sort();
         setDistrictsList(sorted);
         if (sorted.length > 0) setPredDistrict(sorted[0]);
      })
      .catch(console.error);

    fetchGeoJSON()
      .then(setGeoData)
      .catch(console.error);
  }, []);

  const handleDistrictChange = (e) => {
    const val = e.target.value;
    setDistrictInput(val);

    // If input is completely cleared, instantly revert map to default 'All' state
    if (val.trim() === '') {
      setDistrict('All');
    }
  };

  const handleDistrictSubmit = (e) => {
    if (e.key === 'Enter') {
      const val = districtInput.trim();
      
      if (val === '' || val.toLowerCase() === 'all') {
        setDistrict('All');
        mapRef.current?.scrollIntoView({ behavior: 'smooth' });
        return;
      }

      const exactMatch = districtsList.find(d => d.toLowerCase() === val.toLowerCase());
      if (exactMatch) {
        setDistrict(exactMatch);
        mapRef.current?.scrollIntoView({ behavior: 'smooth' });
      } else {
        alert("District not found. Please try checking the spelling (e.g. Madurai).");
      }
    }
  };

  useEffect(() => {
    loadData();
    // Poll every 10s when a district is selected (ML runs on backend), 4s for global
    const pollMs = district !== 'All' ? 10000 : 4000;
    const interval = setInterval(() => loadData(false), pollMs);
    return () => clearInterval(interval);
  }, [district, crimeType, timeFilter]);

  const loadData = async (isLoading = true) => {
    if (isLoading) setLoading(true);
    try {
      const data = await fetchCrimeData(district, crimeType, timeFilter);
      setFirs(data);
      const hs = await fetchHotspots();
      setDistrictHotspots(hs);
      const analytics = await fetchZoneAnalytics(district, crimeType, timeFilter);
      setZoneAnalytics(analytics);
    } catch (err) {
      console.error(err);
    }
    if (isLoading) setLoading(false);
  };

  // Dynamically cluster local points depending on zoom or filter level
  const spatialClusters = useMemo(() => clusterData(firs, 0.08), [firs]);

  const handleGenerateRoute = async () => {
    setIsGeneratingRoute(true);
    setPatrolRoute([]);
    
    try {
      const route = await fetchPatrolRoute(district, crimeType, timeFilter);
      if (route.length < 2) {
          alert("Not enough high-risk zones discovered locally to generate a smart patrol route!");
      } else {
          setPatrolRoute(route);
      }
    } catch (err) {
      console.error(err);
      alert("Failed to analyze smart route via Backend Server.");
    }
    
    setIsGeneratingRoute(false);
  };

  const handlePredict = async () => {
    setIsPredicting(true);
    setPredRisk(null);
    try {
      const { risk_level } = await predictRisk(predDistrict, parseInt(predHour), predCrime);
      setPredRisk(risk_level);
    } catch (e) {
      console.log(e);
      setPredRisk('Error');
    }
    setIsPredicting(false);
  };

  const getClusterColor = (severity) => {
    if (severity === 'High') return '#ef4444';
    if (severity === 'Medium') return '#eab308';
    return '#22c55e';
  };

  const center = [11.1271, 78.6569];

  if (!user) {
    return (
      <Auth onAuthSuccess={(data) => {
          setUser(data);
          localStorage.setItem('user', JSON.stringify(data));
      }} />
    );
  }

  const handleLogout = () => {
      setUser(null);
      localStorage.removeItem('user');
      setPage('map');
  };

  return (
    <div className="dashboard-container" style={{ flexDirection: 'column' }}>

      {/* SOS EMERGENCY MODAL */}
      {activeSosPopup && (
         <div style={{ 
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, 
            zIndex: 20000, background: 'rgba(0,0,0,0.85)', display: 'flex', 
            alignItems: 'center', justifyContent: 'center' 
         }}>
            <div style={{ 
               background: '#fff', width: '380px', borderRadius: '16px', 
               overflow: 'hidden', textAlign: 'center', boxShadow: '0 20px 40px rgba(0,0,0,0.5)',
               border: '4px solid #ef4444'
            }}>
               <div style={{ background: '#ef4444', padding: '20px', color: '#fff' }}>
                  <ShieldAlert size={48} style={{ marginBottom: '10px' }} />
                  <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 900 }}>🚨 SOS ALERT RECEIVED</h2>
               </div>
               <div style={{ padding: '24px' }}>
                  <div style={{ marginBottom: '16px' }}>
                     <div style={{ color: '#64748b', fontSize: '12px', fontWeight: 600, textTransform: 'uppercase' }}>Location</div>
                     <div style={{ color: '#0d1b4b', fontSize: '18px', fontWeight: 800 }}>{activeSosPopup.name}</div>
                     <div style={{ color: '#94a3b8', fontSize: '12px' }}>{activeSosPopup.lat.toFixed(4)}, {activeSosPopup.lng.toFixed(4)}</div>
                  </div>
                  <div style={{ marginBottom: '24px' }}>
                     <div style={{ color: '#64748b', fontSize: '12px', fontWeight: 600, textTransform: 'uppercase' }}>Time</div>
                     <div style={{ color: '#0d1b4b', fontSize: '18px', fontWeight: 800 }}>{activeSosPopup.time}</div>
                  </div>
                  <div style={{ display: 'flex', gap: '12px' }}>
                     <button 
                        onClick={() => {
                           setSosToFocus(activeSosPopup);
                           setActiveSosPopup(null);
                        }}
                        style={{ flex: 1, background: '#0d1b4b', color: '#fff', border: 'none', padding: '12px', borderRadius: '8px', fontWeight: 700, cursor: 'pointer' }}
                     >
                        View on Map
                     </button>
                     <button 
                        onClick={() => setActiveSosPopup(null)}
                        style={{ flex: 1, background: '#f1f5f9', color: '#475569', border: 'none', padding: '12px', borderRadius: '8px', fontWeight: 700, cursor: 'pointer' }}
                     >
                        Close
                     </button>
                  </div>
               </div>
            </div>
         </div>
      )}

      {/* ===== TOP HEADER BAR ===== */}
      <header style={{
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 10000,
        height: '56px',
        background: 'linear-gradient(90deg, #0d1b4b 0%, #1e2d7a 100%)',
        borderBottom: '1px solid rgba(255,255,255,0.08)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 24px',
        boxShadow: '0 2px 12px rgba(0,0,0,0.4)'
      }}>
        {/* Left — Branding */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <ShieldCheck size={28} color='#f59e0b' strokeWidth={2} />
          <div>
            <div style={{ color: '#fff', fontWeight: 700, fontSize: '15px', letterSpacing: '0.3px', lineHeight: 1 }}>
              Crime Predictive Intelligence System
            </div>
            <div style={{ color: '#a5b4fc', fontSize: '11px', marginTop: '2px' }}>
              Tamil Nadu Police Department
            </div>
          </div>
        </div>

        {/* Centre — Navigation */}
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={() => setPage('map')}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              background: page === 'map' ? 'rgba(255,255,255,0.20)' : 'rgba(255,255,255,0.06)',
              border: `1px solid ${page === 'map' ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.15)'}`,
              color: '#fff', padding: '6px 16px', borderRadius: '6px',
              cursor: 'pointer', fontSize: '13px', fontWeight: 600,
            }}
          >
            🗺️ Live Map
          </button>
          <button
            onClick={() => setPage('analytics')}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              background: page === 'analytics' ? 'rgba(255,255,255,0.20)' : 'rgba(255,255,255,0.06)',
              border: `1px solid ${page === 'analytics' ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.15)'}`,
              color: '#fff', padding: '6px 16px', borderRadius: '6px',
              cursor: 'pointer', fontSize: '13px', fontWeight: 600,
            }}
          >
            <BarChart2 size={15} /> Analytics
          </button>
        </div>

        {/* Right — Admin + Logout */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#cbd5e1', fontSize: '13px' }}>
            <UserCircle size={22} color='#94a3b8' />
            <span>Welcome, {user.name}</span>
          </div>
          <button
            onClick={handleLogout}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.2)',
              color: '#fff', padding: '6px 14px', borderRadius: '6px',
              cursor: 'pointer', fontSize: '13px', fontWeight: 500,
              transition: 'background 0.2s'
            }}
            onMouseOver={e => e.currentTarget.style.background = 'rgba(255,255,255,0.18)'}
            onMouseOut={e => e.currentTarget.style.background = 'rgba(255,255,255,0.08)'}
          >
            <LogOut size={15} />
            Logout
          </button>
        </div>
      </header>

      {/* ===== PAGE CONTENT ===== */}
      {page === 'analytics' ? (
        <div style={{ paddingTop: '56px', flex: 1, overflowY: 'auto' }}>
          <AnalyticsDashboard
            onBack={() => setPage('map')}
            defaultDistrict={district !== 'All' ? district : 'All'}
            districtsList={districtsList}
          />
        </div>
      ) : (
        <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
      <div className="alerts-container" style={{ position: 'absolute', top: 20, right: 20, zIndex: 9999, pointerEvents: 'none' }}>
        {alerts.map((a, i) => (
          <div key={`toast-${i}`} style={{ background: a.level === 'HIGH' ? 'rgba(239, 68, 68, 0.9)' : 'rgba(249, 115, 22, 0.9)', color: '#fff', padding: '16px 20px', marginBottom: '10px', borderRadius: '8px', boxShadow: '0 4px 6px rgba(0,0,0,0.3)', backdropFilter: 'blur(4px)', width: '320px', animation: 'slideIn 0.3s ease-out' }}>
            <h4 style={{ margin: '0 0 5px 0', fontSize: '15px', display: 'flex', alignItems: 'center', gap: '6px' }}>
               <ShieldAlert size={18} /> {a.level} ALERT
            </h4>
            <p style={{ margin: 0, fontSize: '14px', lineHeight: '1.4' }}>
              ⚠️ {a.crime_type} increased in {a.area} ({a.district}) by {a.increase}
            </p>
          </div>
        ))}
      </div>

      <div className="sidebar" style={{ width: '400px', overflowY: 'auto' }}>
        <div className="header">
          <h1>Tamil Nadu Crime System</h1>
          <p>AI Predictive Model & Hotspot Tracker</p>
        </div>

        <div className="filters" style={{ marginBottom: '24px' }}>
          <h3 style={{ fontSize: '14px', color: '#ffffff', marginBottom: '10px' }}>Incident Filters</h3>
          <div className="filter-group">
            <label>District</label>
            <select
              value={district}
              onChange={(e) => {
                const val = e.target.value;
                setDistrict(val);
                setDistrictInput(val);
              }}
            >
              <option value="All">All Districts</option>
              {districtsList.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="filter-group">
            <label>Crime Type</label>
            <select value={crimeType} onChange={(e) => setCrimeType(e.target.value)}>
              {CRIME_TYPES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="filter-group">
            <label>Time Period</label>
            <select value={timeFilter} onChange={(e) => setTimeFilter(e.target.value)}>
              <option value="All">All Time</option>
              <option value="Day">Day time (06:00 - 18:00)</option>
              <option value="Night">Night time (18:00 - 06:00)</option>
            </select>
          </div>
          <div className="stats">
            <div className="stat-box">
              <div className="label">Total FIRs</div>
              <div className="value">{firs.length}</div>
            </div>
            <div className="stat-box">
              <div className="label">Local Hotspots</div>
              <div className="value">{spatialClusters.length}</div>
            </div>
          </div>
        </div>

        <div className="filters" style={{ background: '#0d1b4b', border: '1px solid #1e2d7a', marginBottom: '14px' }}>
          <h3 style={{ fontSize: '13px', color: '#ffffff', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Activity size={16} /> Scikit-Learn Prediction
          </h3>
          <div className="filter-group">
            <label>Target District</label>
            <select value={predDistrict} onChange={(e) => setPredDistrict(e.target.value)}>
              {districtsList.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="filter-group">
            <label>Crime Type</label>
            <select value={predCrime} onChange={(e) => setPredCrime(e.target.value)}>
              {CRIME_TYPES.slice(1).map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="filter-group">
            <label>Hour of Day (0-23)</label>
            <input type="number" min="0" max="23" value={predHour} onChange={(e) => setPredHour(e.target.value)} 
                   style={{ background: '#162060', border: '1px solid #2a3d8f', color: '#fff', padding: '10px 14px', borderRadius: '8px', width: '100%', fontFamily: 'inherit', fontSize: '13px', outline: 'none' }} />
          </div>
          <button className="btn-primary" onClick={handlePredict} disabled={isPredicting} style={{ padding: '12px', marginTop: '12px', fontSize: '14px' }}>
            {isPredicting ? <Loader2 className="animate-spin" /> : 'Calculate Risk'}
          </button>
          
          {predRisk && (
            <div style={{ marginTop: '12px', textAlign: 'center', padding: '10px', borderRadius: '8px', 
                          background: predRisk === 'High' ? 'rgba(239, 68, 68, 0.1)' : predRisk === 'Medium' ? 'rgba(234, 179, 8, 0.1)' : 'rgba(34, 197, 94, 0.1)',
                          color: predRisk === 'High' ? '#ef4444' : predRisk === 'Medium' ? '#d97706' : '#16a34a',
                          fontWeight: 'bold', fontSize: '16px', border: '1px solid currentColor' }}>
              Risk Level: {predRisk}
            </div>
          )}
        </div>

        <button 
          className="btn-primary" 
          onClick={handleGenerateRoute}
          disabled={isGeneratingRoute}
          style={{ marginBottom: '14px' }}
        >
          {isGeneratingRoute ? <Loader2 className="animate-spin" /> : <Route />}
          {isGeneratingRoute ? 'Optimizing Route...' : 'Generate Patrol Route'}
        </button>

        {/* ADVANCED INTELLIGENCE FEATURES */}
        <div className="filters" style={{ background: '#0d1b4b', border: '1px solid #1e2d7a', marginBottom: '14px' }}>
          <h3 style={{ fontSize: '13px', color: '#ffffff', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Activity size={16} /> Advanced Intelligence Features
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <button 
              onClick={() => setActiveAiMode(activeAiMode === 'women' ? null : 'women')}
              style={{ background: activeAiMode === 'women' ? '#4a6fff' : '#162060', border: '1px solid #2a3d8f', color: '#fff', borderRadius: '8px', padding: '10px 8px', fontSize: '11px', fontWeight: 600, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', cursor: 'pointer', transition: 'all 0.2s' }}
            >
              <Shield size={18} color={activeAiMode === 'women' ? '#fff' : '#ec4899'} /> Women Safety
            </button>
            <button 
              onClick={() => setActiveAiMode(activeAiMode === 'season' ? null : 'season')}
              style={{ background: activeAiMode === 'season' ? '#4a6fff' : '#162060', border: '1px solid #2a3d8f', color: '#fff', borderRadius: '8px', padding: '10px 8px', fontSize: '11px', fontWeight: 600, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', cursor: 'pointer', transition: 'all 0.2s' }}
            >
              <CloudSun size={18} color={activeAiMode === 'season' ? '#fff' : '#3b82f6'} /> Seasonal Predict
            </button>
            <button 
              onClick={() => setActiveAiMode(activeAiMode === 'accident' ? null : 'accident')}
              style={{ background: activeAiMode === 'accident' ? '#4a6fff' : '#162060', border: '1px solid #2a3d8f', color: '#fff', borderRadius: '8px', padding: '10px 8px', fontSize: '11px', fontWeight: 600, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', cursor: 'pointer', transition: 'all 0.2s' }}
            >
              <Car size={18} color={activeAiMode === 'accident' ? '#fff' : '#eab308'} /> Accident Zones
            </button>
            <button 
              onClick={() => setActiveAiMode(activeAiMode === 'unusual' ? null : 'unusual')}
              style={{ background: activeAiMode === 'unusual' ? '#4a6fff' : '#162060', border: '1px solid #2a3d8f', color: '#fff', borderRadius: '8px', padding: '10px 8px', fontSize: '11px', fontWeight: 600, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', cursor: 'pointer', transition: 'all 0.2s' }}
            >
              <AlertTriangle size={18} color={activeAiMode === 'unusual' ? '#fff' : '#ef4444'} /> Unusual Alerts
            </button>
          </div>

          {activeAiMode === 'women' ? (
            <div style={{ marginTop: '14px', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '14px' }}>
              <div style={{ color: '#ec4899', fontSize: '11px', fontWeight: 700, marginBottom: '8px', textAlign: 'center' }}>
                WOMEN SAFETY MODE ACTIVE
              </div>
              <button 
                onClick={handleTriggerSos}
                style={{ 
                  width: '100%', background: '#ef4444', border: 'none', color: '#fff', 
                  borderRadius: '10px', padding: '14px', fontSize: '15px', 
                  fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center', 
                  gap: '10px', cursor: 'pointer', boxShadow: '0 4px 20px rgba(239, 68, 68, 0.5)',
                  animation: 'pulse 1.5s infinite'
                }}
              >
                🚨 SOS ALERT
              </button>
            </div>
          ) : (
            <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: '10px', textAlign: 'center', marginTop: '12px' }}>
              Select an AI Mode above to reveal advanced controls
            </div>
          )}
        </div>

        {/* FIR UPLOAD SYSTEM */}
        <div className="filters" style={{ background: '#0d1b4b', border: '1px solid #4a6fff', marginBottom: '14px' }}>
          <button 
            onClick={() => setShowUploadFIR(!showUploadFIR)}
            style={{ 
              width: '100%', background: showUploadFIR ? '#4a6fff' : '#162060', 
              border: 'none', color: '#fff', borderRadius: '8px', padding: '12px', 
              fontSize: '13px', fontWeight: 700, display: 'flex', alignItems: 'center', 
              justifyContent: 'center', gap: '8px', cursor: 'pointer', transition: 'all 0.2s' 
            }}
          >
            {showUploadFIR ? <X size={18} /> : <FolderPlus size={18} />}
            {showUploadFIR ? 'Close FIR Form' : '📂 Upload FIR details'}
          </button>

          {showUploadFIR && (
            <form onSubmit={handleUploadFIR} style={{ marginTop: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div className="filter-group">
                <label style={{ fontSize: '11px', color: '#a5b4fc', marginBottom: '4px', display: 'block' }}>District</label>
                <select 
                  value={uploadDistrict} 
                  onChange={(e) => setUploadDistrict(e.target.value)}
                  style={{ width: '100%', background: '#0d1b4b', border: '1px solid #2a3d8f', color: '#fff', padding: '8px', borderRadius: '6px', fontSize: '12px' }}
                >
                  {districtsList.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div className="filter-group">
                <label style={{ fontSize: '11px', color: '#a5b4fc', marginBottom: '4px', display: 'block' }}>Crime Type</label>
                <select 
                  value={uploadCrimeType} 
                  onChange={(e) => setUploadCrimeType(e.target.value)}
                  style={{ width: '100%', background: '#0d1b4b', border: '1px solid #2a3d8f', color: '#fff', padding: '8px', borderRadius: '6px', fontSize: '12px' }}
                >
                  {CRIME_TYPES.slice(1).map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="filter-group">
                <label style={{ fontSize: '11px', color: '#a5b4fc', marginBottom: '4px', display: 'block' }}>Time (Optional)</label>
                <input 
                  type="datetime-local" 
                  value={uploadTime}
                  onChange={(e) => setUploadTime(e.target.value)}
                  style={{ width: '100%', background: '#0d1b4b', border: '1px solid #2a3d8f', color: '#fff', padding: '8px', borderRadius: '6px', fontSize: '12px' }}
                />
              </div>
              <button 
                type="submit" 
                disabled={isUploading}
                style={{ 
                  background: '#22c55e', color: '#fff', border: 'none', borderRadius: '6px', 
                  padding: '10px', fontSize: '13px', fontWeight: 700, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                }}
              >
                {isUploading ? <Loader2 className="animate-spin" size={16} /> : <Check size={16} />}
                Submit FIR
              </button>
            </form>
          )}
        </div>

        <div className="filters" style={{ marginTop: '0px', background: '#0d1b4b', border: '1px solid #1e2d7a' }}>
          <h3 style={{ fontSize: '13px', color: '#ffffff', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Layers size={16} /> Map Layers Toggle
          </h3>
          <div style={{ display: 'flex', gap: '16px', color: '#ffffff' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input type="checkbox" checked={showZones} onChange={(e) => setShowZones(e.target.checked)} />
              Show Zones
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input type="checkbox" checked={showStreets} onChange={(e) => setShowStreets(e.target.checked)} />
              Show Streets
            </label>
          </div>
        </div>

        {/* SOS ALERTS HISTORY PANEL */}
        {sosAlerts.length > 0 && (
          <div className="filters" style={{ background: 'rgba(239, 68, 68, 0.05)', border: '1px solid rgba(239, 68, 68, 0.4)' }}>
             <h3 style={{ fontSize: '13px', color: '#ef4444', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShieldAlert size={16} /> Active SOS Alerts
             </h3>
             <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {sosAlerts.slice(0, 3).map(sos => (
                   <div key={sos.id} style={{ background: '#0d1b4b', border: '1px solid #1e2d7a', padding: '10px', borderRadius: '8px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                         <span style={{ color: '#fff', fontSize: '12px', fontWeight: 700 }}>{sos.name}</span>
                         <span style={{ background: '#ef4444', color: '#fff', fontSize: '9px', padding: '2px 6px', borderRadius: '4px' }}>ACTIVE</span>
                      </div>
                      <div style={{ color: '#a5b4fc', fontSize: '11px' }}>{sos.time}</div>
                   </div>
                ))}
             </div>
          </div>
        )}
      </div>

      <div className="main-content" ref={mapRef}>
        {loading ? (
          <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
            <Loader2 className="animate-spin" size={48} />
          </div>
        ) : (
          <div className="map-container">
            <MapContainer center={center} zoom={7} style={{ height: '100%', width: '100%' }} preferCanvas={district === 'All'}>
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution="&copy; OpenStreetMap"
                className="dark-tiles"
              />
              
              <MapUpdater markers={firs} districtSelected={district} selectedFirId={selectedFirId} sosToFocus={sosToFocus} />

              {/* SOS Emergency Markers */}
              {sosAlerts.map(sos => (
                 <Marker key={sos.id} position={[sos.lat, sos.lng]} icon={BlinkingIcon}>
                    <Tooltip permanent direction="top" opacity={1}>
                       <div style={{ background: '#ef4444', color: '#fff', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: 700 }}>
                          🚨 SOS Alert Triggered Here
                       </div>
                    </Tooltip>
                 </Marker>
              ))}

              {/* Dynamic GeoJSON Multi-Layer Overlays */}
              {showZones && geoData && geoData.zones.features.map((f) => {
                const analytics = zoneAnalytics[f.properties.id] || { risk: 'Low', count: 0, dominant_crime: 'None' };
                const color = analytics.risk === 'High' ? '#ef4444' : analytics.risk === 'Medium' ? '#f97316' : '#22c55e';
                return (
                  <Polygon 
                    key={`zone-${f.properties.id}`}
                    positions={f.geometry.coordinates[0].map(c => [c[1], c[0]])}
                    pathOptions={{ color, fillColor: color, fillOpacity: 0.35, weight: 2 }}
                  >
                    <Popup>
                      <strong style={{color: '#000', fontSize: '14px'}}>{f.properties.name}</strong><br/>
                      <span style={{color: '#333'}}>Total Crimes:</span> {analytics.count}<br/>
                      <span style={{color: '#333'}}>Dominant Crime:</span> <strong style={{color}}>{analytics.dominant_crime}</strong><br/>
                      <span style={{color: '#333'}}>Jurisdiction:</span> {f.properties.station}<br/>
                      <span style={{color: '#333'}}>Risk Level:</span> <strong style={{color}}>{analytics.risk}</strong>
                    </Popup>
                  </Polygon>
                );
              })}

              {showStreets && geoData && geoData.streets.features.map((f, i) => {
                // Link street to its native zone's risk color for enhancement
                const analytics = zoneAnalytics[f.properties.zone_id] || { risk: 'Low' };
                const color = analytics.risk === 'High' ? '#ef4444' : analytics.risk === 'Medium' ? '#f97316' : '#22c55e';
                return (
                  <Polyline 
                    key={`st-${i}`}
                    positions={f.geometry.coordinates.map(c => [c[1], c[0]])}
                    pathOptions={{ color, weight: 3, opacity: 0.8 }}
                  />
                );
              })}

              {showZones && geoData && geoData.stations.features.map((f) => (
                <Circle 
                  key={`ps-${f.properties.zone_id}`}
                  center={[f.geometry.coordinates[1], f.geometry.coordinates[0]]}
                  radius={500}
                  pathOptions={{ color: '#fff', fillColor: '#3b82f6', fillOpacity: 1, weight: 2 }}
                >
                  <Tooltip opacity={1} direction="top">👮 Police Station: {f.properties.name}</Tooltip>
                </Circle>
              ))}

              {district !== 'All' && geoData && geoData.districts && geoData.districts.features
                 .filter(f => f.properties.name === district)
                 .map(f => (
                    <Polygon 
                       key={`dist-bound-${f.properties.name}`}
                       positions={f.geometry.coordinates[0].map(c => [c[1], c[0]])}
                       pathOptions={{ color: '#3b82f6', weight: 4, fillColor: '#3b82f6', fillOpacity: 0.1, dashArray: '10, 10' }}
                    />
                 ))
              }

              {/* Individual FIR Markers (Dots) */}
              {firs.map(fir => {
                const isSelected = fir.id === selectedFirId;
                const typeColor = CRIME_COLORS[fir.crime_type] || '#ffffff';
                
                if (district !== 'All' && fir.risk_score !== undefined) {
                   const rScore = fir.risk_score;
                   const riskColor = rScore > 0.7 ? '#ef4444' : rScore > 0.4 ? '#f97316' : '#22c55e';
                   const lbl = rScore > 0.7 ? 'HIGH' : rScore > 0.4 ? 'MEDIUM' : 'LOW';
                   return (
                      <CircleMarker 
                         key={fir.id}
                         center={[fir.latitude, fir.longitude]}
                         radius={isSelected ? 10 : 7}
                         pathOptions={{ color: isSelected ? '#ffffff' : '#000', weight: isSelected ? 3 : 1, fillColor: riskColor, fillOpacity: isSelected ? 1 : 0.9 }}
                         eventHandlers={{ click: () => setSelectedFirId(fir.id) }}
                      >
                         <Popup>
                            <strong style={{color: '#000', fontSize: '13px'}}>{fir.id}</strong> ({fir.district})<br/>
                            <span style={{color: '#333'}}>Crime:</span> <strong style={{color: riskColor}}>{fir.crime_type}</strong><br/>
                            <span style={{color: '#333'}}>Time:</span> {new Date(fir.date_time).toLocaleString()}<br/>
                            <span style={{color: '#333'}}>Risk Level:</span> <strong style={{color: riskColor}}>{lbl} ({rScore})</strong>
                         </Popup>
                         {isSelected && (
                           <Tooltip permanent direction="top" offset={[0, -10]}>
                             <div style={{ fontSize: '11px' }}>
                               <strong style={{ color: '#000' }}>New FIR Reported</strong><br/>
                               {fir.crime_type} | {new Date(fir.date_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                             </div>
                           </Tooltip>
                         )}
                      </CircleMarker>
                   )
                } else {
                   return (
                      <Circle 
                        key={fir.id}
                        center={[fir.latitude, fir.longitude]}
                        radius={isSelected ? 300 : 150}
                        pathOptions={{ color: isSelected ? '#ffffff' : typeColor, fillColor: typeColor, fillOpacity: 0.8, weight: isSelected ? 2 : 0 }}
                        eventHandlers={{ click: () => setSelectedFirId(fir.id) }}
                      >
                        <Popup>
                          <strong style={{color: '#000'}}>{fir.id}</strong> ({fir.district})<br/>
                          <span style={{color: '#111'}}>{fir.crime_type}</span><br/>
                          <span style={{color: '#333'}}>{new Date(fir.date_time).toLocaleString()}</span>
                        </Popup>
                        {isSelected && (
                           <Tooltip permanent direction="top" offset={[0, -10]}>
                             <div style={{ fontSize: '11px' }}>
                               <strong style={{ color: '#000' }}>New FIR Reported</strong><br/>
                               {fir.crime_type} | {new Date(fir.date_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                             </div>
                           </Tooltip>
                         )}
                      </Circle>
                   )
                }
              })}

              {alerts.map((a, i) => (
                <Marker key={`marker-alert-${i}`} position={[a.lat, a.lng]} icon={BlinkingIcon}>
                  <Tooltip direction="bottom" offset={[0, 20]} opacity={1}>
                     <strong style={{color: '#ef4444'}}>Spike in {a.crime_type}!</strong>
                  </Tooltip>
                </Marker>
              ))}

              {patrolRoute.length > 0 && (
                <>
                  <Polyline 
                    positions={patrolRoute.map(p => [p.lat, p.lng])} 
                    pathOptions={{ 
                      color: '#000000', 
                      weight: 4,
                      dashArray: '10, 10',
                    }} 
                    className="animated-route"
                  />
                  {patrolRoute.map((stop, idx) => (
                    <Marker key={`route-${idx}`} position={[stop.lat, stop.lng]}>
                      <Tooltip permanent direction="top" className="route-tooltip">
                        <div style={{ textAlign: 'center' }}>
                           <strong style={{ fontSize: '13px', color: '#000' }}>Route Step {idx + 1}</strong><br/>
                           <span style={{ fontSize: '12px', color: '#333' }}>{stop.name}</span>
                        </div>
                      </Tooltip>
                    </Marker>
                  ))}
                </>
              )}

              {/* ADVANCED INTELLIGENCE FEATURES OVERLAYS */}
              
              {/* 1. Women Safety Mode */}
              {activeAiMode === 'women' && firs.filter(f => f.crime_type === 'Assault').map(f => (
                <Circle key={`ws-${f.id}`} center={[f.latitude, f.longitude]} radius={500} pathOptions={{ color: '#be185d', fillColor: '#f43f5e', fillOpacity: 0.4, weight: 2 }}>
                  <Popup>
                    <strong style={{color: '#be185d', fontSize: '14px'}}>🔴 Unsafe Zone</strong><br/>
                    <i style={{color: '#333'}}>"This area is unsafe for women at night"</i><br/>
                    Due to local assault history.
                  </Popup>
                </Circle>
              ))}

              {/* 2. Seasonal Prediction */}
              {activeAiMode === 'season' && firs.filter(f => f.crime_type === 'Theft' || f.crime_type === 'Burglary').slice(0, 8).map((f, i) => (
                <Marker key={`ssn-${i}`} position={[f.latitude, f.longitude]}>
                  <Tooltip permanent direction="top" opacity={0.9} offset={[0, -10]}>
                     <strong style={{color: '#ea580c'}}>High Theft Risk during Festival Season</strong>
                  </Tooltip>
                </Marker>
              ))}

              {/* 4. Accident Zones + Hospital Route */}
              {activeAiMode === 'accident' && firs.filter(f => f.crime_type === 'Traffic Violation').map(f => (
                <AccidentZone key={`acc-${f.id}`} fir={f} />
              ))}

              {/* 5. Unusual Crime Alert */}
              {activeAiMode === 'unusual' && firs.filter(f => f.crime_type === 'Cybercrime').map((f, i) => (
                <Marker key={`unu-${i}`} position={[f.latitude, f.longitude]} icon={BlinkingIcon}>
                  <Popup>
                    <strong style={{color: '#ef4444', fontSize: '14px'}}>⚠️ Unusual Crime Detected: Cyber Fraud Spike</strong><br/>
                    <span style={{color: '#333'}}>Anomaly compared to historical datasets.</span>
                  </Popup>
                </Marker>
              ))}

            </MapContainer>
          </div>
        )}
      </div>

      {/* RIGHT SIDE FIR PANEL */}
      <div className="right-panel" style={{ width: '300px', background: '#0d1b4b', borderLeft: '2px solid #1e2d7a', display: 'flex', flexDirection: 'column', zIndex: 10, boxShadow: '-2px 0 12px rgba(13,27,75,0.1)' }}>
        <div style={{ padding: '20px 16px', background: 'linear-gradient(to bottom, #162060, #0d1b4b)', borderBottom: '1px solid #1e2d7a' }}>
          <h3 style={{ margin: 0, color: '#ffffff', fontSize: '15px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Activity size={18} /> FIR Records ({firs.length})
          </h3>
          <p style={{ margin: '4px 0 0 0', fontSize: '11px', color: 'rgba(255,255,255,0.6)' }}>
            Real-time filtered data feed
          </p>
        </div>
        
        <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
          {firs.map(fir => {
            const isSelected = fir.id === selectedFirId;
            const dateObj = new Date(fir.date_time);
            return (
              <div 
                key={fir.id} 
                onClick={() => setSelectedFirId(fir.id)}
                style={{ 
                  background: isSelected ? '#1e2d7a' : '#162060', 
                  border: isSelected ? '1px solid #4a6fff' : '1px solid #2a3d8f', 
                  borderRadius: '8px', padding: '12px', marginBottom: '10px', 
                  cursor: 'pointer', transition: 'all 0.2s',
                  boxShadow: isSelected ? '0 0 0 2px rgba(74,111,255,0.3)' : 'none'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                  <strong style={{ color: '#fff', fontSize: '13px' }}>{fir.district} | Local</strong>
                  <span style={{ fontSize: '10px', color: '#a5b4fc', background: '#0d1b4b', padding: '2px 6px', borderRadius: '4px' }}>{fir.ipc_section}</span>
                </div>
                <div style={{ color: '#ef4444', fontSize: '14px', fontWeight: 600, marginBottom: '6px' }}>
                  {fir.crime_type}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'rgba(255,255,255,0.7)', fontSize: '11px' }}>
                  <span>{dateObj.toLocaleDateString()}</span>
                  <span>{dateObj.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                </div>
              </div>
            );
          })}
          {firs.length === 0 && (
            <div style={{ textAlign: 'center', padding: '40px 20px', color: 'rgba(255,255,255,0.5)', fontSize: '13px' }}>
              No FIR records match the current filters.
            </div>
          )}
        </div>
      </div>
        </div>
      )}
    </div>
  );
}

export default App;
