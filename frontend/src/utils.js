export function clusterData(data, gridSize = 0.05) {
  if (!data || data.length === 0) return [];

  const clustersMap = new Map();

  data.forEach((fir) => {
    // Snap lat/lng to grid
    const latGrid = Math.floor(fir.latitude / gridSize);
    const lngGrid = Math.floor(fir.longitude / gridSize);
    const gridKey = `${latGrid},${lngGrid}`;

    if (!clustersMap.has(gridKey)) {
      clustersMap.set(gridKey, {
        points: [],
        centroidLat: 0,
        centroidLng: 0,
      });
    }
    clustersMap.get(gridKey).points.push(fir);
  });

  const clusters = [];
  
  clustersMap.forEach((cluster, key) => {
    const count = cluster.points.length;
    
    // Determine severity relative to scale
    let severity = 'Low';
    if (count > 8) severity = 'High';
    else if (count > 3) severity = 'Medium';

    // Calculate centroid
    const sumLat = cluster.points.reduce((sum, p) => sum + p.latitude, 0);
    const sumLng = cluster.points.reduce((sum, p) => sum + p.longitude, 0);
    
    clusters.push({
      id: key,
      count,
      severity,
      latitude: sumLat / count,
      longitude: sumLng / count,
    });
  });

  return clusters;
}
