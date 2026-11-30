import { Vehicle } from '../types/telematics';
import { calculateHaversineDistanceKm } from './kinematics';

export interface CorridorGeofence {
  id: string;
  name: string;
  corridorKey: string;
  color: string;
  maxDeviationKm: number;
  waypoints: [number, number][];
}

export const CORRIDOR_GEOFENCES: CorridorGeofence[] = [
  {
    id: 'corridor-i70',
    name: 'I-70 Midwest Freight Spine (Columbus → St. Louis)',
    corridorKey: 'I-70',
    color: '#5F737E',
    maxDeviationKm: 25,
    waypoints: [
      [39.9612, -82.9988], // Columbus, OH
      [40.1234, -84.2156], // Dayton/Troy, OH
      [39.7684, -86.1581], // Indianapolis, IN
      [39.4667, -87.4139], // Terre Haute, IN
      [38.6270, -90.1994], // St. Louis, MO
    ],
  },
  {
    id: 'corridor-i80',
    name: 'I-80 Great Plains & Lakes (Cleveland → Denver)',
    corridorKey: 'I-80',
    color: '#5F737E',
    maxDeviationKm: 25,
    waypoints: [
      [41.4993, -81.6944], // Cleveland, OH
      [41.6528, -83.5379], // Toledo, OH
      [41.8781, -87.6298], // Chicago, IL
      [41.5868, -93.6250], // Des Moines, IA
      [41.2565, -95.9345], // Omaha, NE
      [39.7392, -104.9903], // Denver, CO
    ],
  },
  {
    id: 'corridor-i95',
    name: 'I-95 Mid-Atlantic & Port Transit (Newark → Richmond)',
    corridorKey: 'I-95',
    color: '#5F737E',
    maxDeviationKm: 25,
    waypoints: [
      [40.7357, -74.1724], // Newark, NJ
      [40.6023, -75.4714], // Allentown / I-78 Spur
      [39.9526, -75.1652], // Philadelphia, PA
      [39.2904, -76.6122], // Baltimore, MD
      [37.5407, -77.4360], // Richmond, VA
    ],
  },
  {
    id: 'corridor-i65-i75',
    name: 'I-65 / I-75 Southern Corridor (Detroit → Atlanta)',
    corridorKey: 'I-65',
    color: '#5F737E',
    maxDeviationKm: 25,
    waypoints: [
      [42.3314, -83.0458], // Detroit, MI
      [39.7684, -86.1581], // Indianapolis, IN
      [38.2527, -85.7585], // Louisville, KY
      [36.1627, -86.7816], // Nashville, TN
      [35.0456, -85.3097], // Chattanooga, TN
      [33.7490, -84.3880], // Atlanta, GA
    ],
  },
  {
    id: 'corridor-i35',
    name: 'I-35 Heartland Express (Kansas City → Des Moines)',
    corridorKey: 'I-35',
    color: '#5F737E',
    maxDeviationKm: 25,
    waypoints: [
      [39.0997, -94.5786], // Kansas City, MO
      [40.0400, -94.8467], // Mound City / I-29-35
      [41.5868, -93.6250], // Des Moines, IA
    ],
  },
  {
    id: 'corridor-i76',
    name: 'I-76 PA Turnpike (Pittsburgh → Harrisburg)',
    corridorKey: 'I-76',
    color: '#5F737E',
    maxDeviationKm: 25,
    waypoints: [
      [40.4406, -79.9959], // Pittsburgh, PA
      [40.2732, -76.8867], // Harrisburg, PA
      [39.9526, -75.1652], // Philadelphia, PA
    ],
  },
];

function pointToSegmentDistanceKm(
  pLat: number,
  pLon: number,
  aLat: number,
  aLon: number,
  bLat: number,
  bLon: number
): number {
  const ax = aLon;
  const ay = aLat;
  const bx = bLon;
  const by = bLat;
  const px = pLon;
  const py = pLat;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  let t = 0;
  if (lenSq > 0) {
    t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  }
  const projLon = ax + t * dx;
  const projLat = ay + t * dy;
  return calculateHaversineDistanceKm(pLat, pLon, projLat, projLon);
}

export function findVehicleCorridor(vehicle: Vehicle): CorridorGeofence {
  const c = vehicle.corridor.toUpperCase();
  if (c.includes('I-80')) return CORRIDOR_GEOFENCES[1];
  if (c.includes('I-95') || c.includes('I-78')) return CORRIDOR_GEOFENCES[2];
  if (c.includes('I-65') || c.includes('I-24') || c.includes('I-75')) return CORRIDOR_GEOFENCES[3];
  if (c.includes('I-35')) return CORRIDOR_GEOFENCES[4];
  if (c.includes('I-76')) return CORRIDOR_GEOFENCES[5];
  return CORRIDOR_GEOFENCES[0];
}

export function computeCorridorDeviationKm(vehicle: Vehicle): {
  corridor: CorridorGeofence;
  deviationKm: number;
  isBreached: boolean;
} {
  const corridor = findVehicleCorridor(vehicle);
  const lat = vehicle.current_telemetry.location.latitude;
  const lon = vehicle.current_telemetry.location.longitude;

  let minKm = Infinity;
  for (let i = 0; i < corridor.waypoints.length - 1; i++) {
    const [aLat, aLon] = corridor.waypoints[i];
    const [bLat, bLon] = corridor.waypoints[i + 1];
    const dist = pointToSegmentDistanceKm(lat, lon, aLat, aLon, bLat, bLon);
    if (dist < minKm) minKm = dist;
  }

  const deviationKm = Number.isFinite(minKm) ? Math.round(minKm * 10) / 10 : 0;
  return {
    corridor,
    deviationKm,
    isBreached: deviationKm > corridor.maxDeviationKm,
  };
}

export interface VehicleTrailAnalysis {
  reportedTrail: [number, number][];
  deadReckonedTrail: [number, number][];
  deadReckonedPosition: [number, number];
  divergenceKm: number;
  corridorDeviationKm: number;
  isGeofenceBreached: boolean;
  corridorName: string;
}

/**
 * Computes both the reported GNSS breadcrumb trail and a physical dead-reckoned
 * path projected from the last non-anomalous anchor using J1939 wheel speed.
 */
export function analyzeVehicleTrails(vehicle: Vehicle): VehicleTrailAnalysis {
  const packets = [...vehicle.history, vehicle.current_telemetry];
  const reportedTrail: [number, number][] = packets.map((p) => [
    p.location.latitude,
    p.location.longitude,
  ]);

  // Find last clean (non-spoofed, non-jammed) packet to anchor physical dead-reckoning
  let anchorIdx = -1;
  for (let i = packets.length - 1; i >= 0; i--) {
    const f = packets[i].anomaly_flags;
    if (!f.is_spoofed && !f.is_impossible_travel && !f.is_jammed) {
      anchorIdx = i;
      break;
    }
  }
  if (anchorIdx === -1) {
    anchorIdx = 0;
  }

  const anchorPacket = packets[anchorIdx];
  const deadReckonedTrail: [number, number][] = packets
    .slice(0, anchorIdx + 1)
    .map((p) => [p.location.latitude, p.location.longitude]);

  let drLat = anchorPacket.location.latitude;
  let drLon = anchorPacket.location.longitude;

  // Estimate heading vector from earlier clean packet if available
  const prevClean = anchorIdx > 0 ? packets[anchorIdx - 1] : null;
  let dLatUnit = 0.00035;
  let dLonUnit = 0.00035;
  if (prevClean) {
    const rawDLat = anchorPacket.location.latitude - prevClean.location.latitude;
    const rawDLon = anchorPacket.location.longitude - prevClean.location.longitude;
    const mag = Math.hypot(rawDLat, rawDLon);
    if (mag > 0.00001) {
      dLatUnit = rawDLat / mag;
      dLonUnit = rawDLon / mag;
    }
  } else {
    const mag = Math.hypot(dLatUnit, dLonUnit);
    dLatUnit /= mag;
    dLonUnit /= mag;
  }

  // Project physical travel forward from wheel speed for subsequent packets
  for (let i = anchorIdx + 1; i < packets.length; i++) {
    const prev = packets[i - 1];
    const curr = packets[i];
    const dtHours = Math.max(
      (new Date(curr.timestamp_utc).getTime() - new Date(prev.timestamp_utc).getTime()) / 3600000,
      3 / 3600
    );
    const distanceKm = curr.engine.wheel_speed_kmh * dtHours;
    // Approximate degrees per km (~111 km/deg)
    const stepDeg = distanceKm / 111;
    drLat += dLatUnit * stepDeg;
    drLon += dLonUnit * stepDeg;
    deadReckonedTrail.push([drLat, drLon]);
  }

  const reportedPos: [number, number] = [
    vehicle.current_telemetry.location.latitude,
    vehicle.current_telemetry.location.longitude,
  ];
  const deadReckonedPosition: [number, number] = [drLat, drLon];

  const divergenceKm =
    Math.round(
      calculateHaversineDistanceKm(
        reportedPos[0],
        reportedPos[1],
        deadReckonedPosition[0],
        deadReckonedPosition[1]
      ) * 10
    ) / 10;

  const geofence = computeCorridorDeviationKm(vehicle);

  return {
    reportedTrail,
    deadReckonedTrail,
    deadReckonedPosition,
    divergenceKm,
    corridorDeviationKm: geofence.deviationKm,
    isGeofenceBreached: geofence.isBreached,
    corridorName: geofence.corridor.name,
  };
}
