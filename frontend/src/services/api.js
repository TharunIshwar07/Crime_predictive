export const fetchDistricts = async () => {
  const res = await fetch('http://127.0.0.1:5000/districts');
  return await res.json();
};

export const fetchGeoJSON = async () => {
  const res = await fetch('http://127.0.0.1:5000/geojson');
  return await res.json();
};

export const fetchZoneAnalytics = async (district = 'All', crimeType = 'All', timeRange = 'All') => {
  const url = new URL('http://127.0.0.1:5000/zone-analytics');
  if (district !== 'All') url.searchParams.append('district', district);
  if (crimeType !== 'All') url.searchParams.append('crime_type', crimeType);
  if (timeRange !== 'All') url.searchParams.append('time_range', timeRange);
  const res = await fetch(url);
  return await res.json();
};

export const fetchPatrolRoute = async (district = 'All', crimeType = 'All', timeRange = 'All') => {
  const url = new URL('http://127.0.0.1:5000/api/patrol-route');
  if (district !== 'All') url.searchParams.append('district', district);
  if (crimeType !== 'All') url.searchParams.append('crime_type', crimeType);
  if (timeRange !== 'All') url.searchParams.append('time_range', timeRange);
  const res = await fetch(url);
  return await res.json();
};

import axios from 'axios';

export const fetchAlerts = async () => {
  const res = await axios.get('http://127.0.0.1:5000/api/alerts');
  return res.data;
};

export const fetchCrimeData = async (district = 'All', crimeType = 'All', timeRange = 'All') => {
  const url = new URL('http://127.0.0.1:5000/crime-data');
  if (district !== 'All') url.searchParams.append('district', district);
  if (crimeType !== 'All') url.searchParams.append('crime_type', crimeType);
  if (timeRange !== 'All') url.searchParams.append('time_range', timeRange);
  
  const res = await fetch(url);
  return await res.json();
};

export const fetchHotspots = async () => {
  const res = await fetch('http://127.0.0.1:5000/hotspots');
  return await res.json();
};

export const predictRisk = async (district, hour, crimeType) => {
  const res = await fetch('http://127.0.0.1:5000/predict', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ district, hour, crime_type: crimeType })
  });
  return await res.json();
};
