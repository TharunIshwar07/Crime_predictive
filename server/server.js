const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

const DATA_FILE = path.join(__dirname, 'firs.json');

// Center roughly around New York City
const CENTER_LAT = 40.7128;
const CENTER_LNG = -74.0060;

const CRIME_TYPES = ['Theft', 'Assault', 'Burglary', 'Vandalism', 'Robbery', 'Cybercrime', 'Traffic Violation'];

function generateDummyData(count) {
  const data = [];
  for (let i = 0; i < count; i++) {
    // Generate some clusters
    const isHotspot1 = Math.random() < 0.3; // 30% in hotspot 1
    const isHotspot2 = Math.random() < 0.2; // 20% in hotspot 2
    
    let latOffset, lngOffset;
    
    if (isHotspot1) {
      // Hotspot 1: tightly clustered around center + small offset
      latOffset = (Math.random() - 0.5) * 0.02 + 0.02;
      lngOffset = (Math.random() - 0.5) * 0.02 + 0.02;
    } else if (isHotspot2) {
      // Hotspot 2: tightly clustered around center - small offset
      latOffset = (Math.random() - 0.5) * 0.015 - 0.015;
      lngOffset = (Math.random() - 0.5) * 0.015 - 0.015;
    } else {
      // Scattered
      latOffset = (Math.random() - 0.5) * 0.1;
      lngOffset = (Math.random() - 0.5) * 0.1;
    }

    const type = CRIME_TYPES[Math.floor(Math.random() * CRIME_TYPES.length)];
    
    // Random date within the last 30 days
    const date = new Date();
    date.setDate(date.getDate() - Math.floor(Math.random() * 30));
    date.setHours(Math.floor(Math.random() * 24));
    date.setMinutes(Math.floor(Math.random() * 60));

    data.push({
      id: `FIR-${1000 + i}`,
      crime_type: type,
      latitude: CENTER_LAT + latOffset,
      longitude: CENTER_LNG + lngOffset,
      date_time: date.toISOString(),
    });
  }
  return data;
}

// Generate data if not exists
if (!fs.existsSync(DATA_FILE)) {
  const dummyData = generateDummyData(300);
  fs.writeFileSync(DATA_FILE, JSON.stringify(dummyData, null, 2));
  console.log(`Generated ${dummyData.length} FIR records.`);
}

app.get('/api/firs', (req, res) => {
  if (fs.existsSync(DATA_FILE)) {
    const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
    res.json(data);
  } else {
    res.status(404).json({ error: 'Data not found' });
  }
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
