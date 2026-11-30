import React, { useEffect, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  CircleMarker,
  Polyline,
  Tooltip,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import { Vehicle } from '../../types/telematics';
import { ChevronRight, Route, Compass, ShieldAlert } from 'lucide-react';
import { CORRIDOR_GEOFENCES, analyzeVehicleTrails } from '../../utils/geofences';

interface TacticalMapProps {
  vehicles: Vehicle[];
  onSelectVehicle: (vehicle: Vehicle) => void;
  selectedVehicleId: string | null;
}

// Custom Leaflet Icons styled with soft organic colors
const createCustomMarkerIcon = (status: Vehicle['status'], isSelected: boolean) => {
  const isNormal = status === 'Normal';
  const isJammed = status === 'Jammed';
  const isSpoofed = status === 'Spoofed';

  const bgColor = isNormal ? '#43654C' : isJammed ? '#C2593F' : isSpoofed ? '#C88332' : '#5F737E';
  const strokeColor = isSelected ? '#23211E' : '#FFFFFF';
  const size = isSelected ? 32 : 26;

  const svgHtml = `
    <div style="position: relative; width: ${size}px; height: ${size}px; display: flex; items-center; justify-content: center;">
      ${!isNormal ? `<div style="position: absolute; width: 100%; height: 100%; border-radius: 9999px; background-color: ${bgColor}; opacity: 0.4; animation: ping 2s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>` : ''}
      <div style="width: ${size}px; height: ${size}px; border-radius: 9999px; background-color: ${bgColor}; border: 2.5px solid ${strokeColor}; box-shadow: 0 4px 12px rgba(35,33,30,0.25); display: flex; align-items: center; justify-content: center; color: #FFFFFF; font-family: 'JetBrains Mono', monospace; font-size: ${size > 26 ? '12px' : '10px'}; font-weight: bold;">
        ${status === 'Jammed' ? '⚡' : status === 'Spoofed' ? '🛰' : '●'}
      </div>
    </div>
  `;

  return L.divIcon({
    html: svgHtml,
    className: 'custom-fleet-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
};

function MapRecenter({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center);
  }, [center, map]);
  return null;
}

export const TacticalMap: React.FC<TacticalMapProps> = ({
  vehicles,
  onSelectVehicle,
  selectedVehicleId,
}) => {
  const [mapCenter, setMapCenter] = useState<[number, number]>([39.8283, -88.5795]); // US Midwest Logistics Hub
  const [showCorridors, setShowCorridors] = useState(true);
  const [showTrails, setShowTrails] = useState(true);
  const [showDeadReckoning, setShowDeadReckoning] = useState(true);

  const selectedVehicle = vehicles.find((v) => v.id === selectedVehicleId);

  useEffect(() => {
    if (selectedVehicle) {
      setMapCenter([
        selectedVehicle.current_telemetry.location.latitude,
        selectedVehicle.current_telemetry.location.longitude,
      ]);
    }
  }, [selectedVehicle]);

  const trailAnalyses = vehicles.map((v) => ({
    vehicle: v,
    analysis: analyzeVehicleTrails(v),
  }));

  const anomalyCount = vehicles.filter((v) => v.status !== 'Normal').length;
  const geofenceBreachCount = trailAnalyses.filter((item) => item.analysis.isGeofenceBreached).length;

  return (
    <div className="bg-editorial-surface rounded-3xl border border-editorial-border p-4 shadow-soft-sm relative overflow-hidden mb-6">
      {/* Map Overlay Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-3 pb-3 border-b border-editorial-border-subtle">
        <div>
          <div className="flex items-center space-x-2">
            <h3 className="font-serif font-bold text-lg text-editorial-ink">
              Geospatial Fleet Tracking & Anomaly Radar
            </h3>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-editorial-surface-warm text-editorial-ink-secondary border border-editorial-border">
              Dead-Reckoning & Geofence
            </span>
          </div>
          <p className="text-xs text-editorial-ink-secondary">
            Comparing reported GNSS breadcrumbs against J1939 physical dead-reckoning & authorized highway corridors.
          </p>
        </div>

        {/* Layer Toggles & Tactical Legend */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setShowCorridors((prev) => !prev)}
            className={`flex items-center space-x-1 px-2.5 py-1 rounded-full border transition-colors ${
              showCorridors
                ? 'bg-editorial-ink text-editorial-surface border-editorial-ink font-semibold'
                : 'bg-editorial-surface-warm text-editorial-ink-secondary border-editorial-border'
            }`}
          >
            <Route className="w-3 h-3" />
            <span>Corridors</span>
          </button>

          <button
            type="button"
            onClick={() => setShowTrails((prev) => !prev)}
            className={`flex items-center space-x-1 px-2.5 py-1 rounded-full border transition-colors ${
              showTrails
                ? 'bg-editorial-ink text-editorial-surface border-editorial-ink font-semibold'
                : 'bg-editorial-surface-warm text-editorial-ink-secondary border-editorial-border'
            }`}
          >
            <span>Breadcrumbs</span>
          </button>

          <button
            type="button"
            onClick={() => setShowDeadReckoning((prev) => !prev)}
            className={`flex items-center space-x-1 px-2.5 py-1 rounded-full border transition-colors ${
              showDeadReckoning
                ? 'bg-sage-700 text-editorial-surface border-sage-700 font-semibold'
                : 'bg-editorial-surface-warm text-editorial-ink-secondary border-editorial-border'
            }`}
          >
            <Compass className="w-3 h-3" />
            <span>Dead-Reckoning</span>
          </button>

          <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-sage-50 text-sage-700 border border-sage-200">
            <span className="w-2 h-2 rounded-full bg-sage-600"></span>
            <span>Normal ({vehicles.filter(v => v.status === 'Normal').length})</span>
          </div>
          <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-terracotta-50 text-terracotta-700 border border-terracotta-200">
            <span className="w-2 h-2 rounded-full bg-terracotta-600 animate-pulse"></span>
            <span>Jammed ({vehicles.filter(v => v.status === 'Jammed').length})</span>
          </div>
          <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-ochre-50 text-ochre-700 border border-ochre-200">
            <span className="w-2 h-2 rounded-full bg-ochre-600 animate-pulse"></span>
            <span>Spoofed ({vehicles.filter(v => v.status === 'Spoofed').length})</span>
          </div>
        </div>
      </div>

      {/* Map Container */}
      <div className="h-[480px] w-full rounded-2xl overflow-hidden relative border border-editorial-border-subtle shadow-inner-soft">
        <MapContainer
          center={mapCenter}
          zoom={5}
          scrollWheelZoom={true}
          style={{ height: '100%', width: '100%' }}
        >
          {/* Warm, Muted CartoDB Positron Map Tiles matching the soft organic theme */}
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
            url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
          />

          <MapRecenter center={mapCenter} />

          {/* Authorized Logistics Corridor Geofence Polylines */}
          {showCorridors &&
            CORRIDOR_GEOFENCES.map((corridor) => (
              <Polyline
                key={corridor.id}
                positions={corridor.waypoints}
                pathOptions={{
                  color: '#5F737E',
                  weight: 3,
                  opacity: 0.35,
                  dashArray: '8, 6',
                }}
              >
                <Tooltip sticky>{corridor.name} (±{corridor.maxDeviationKm} km buffer)</Tooltip>
              </Polyline>
            ))}

          {trailAnalyses.map(({ vehicle, analysis }) => {
            const isSelected = vehicle.id === selectedVehicleId;
            const isJammed = vehicle.status === 'Jammed';
            const isSpoofed = vehicle.status === 'Spoofed';
            const lat = vehicle.current_telemetry.location.latitude;
            const lng = vehicle.current_telemetry.location.longitude;
            const trailColor = isJammed ? '#C2593F' : isSpoofed ? '#C88332' : '#43654C';

            return (
              <React.Fragment key={vehicle.id}>
                {/* Reported GNSS Breadcrumb Trail */}
                {showTrails && analysis.reportedTrail.length > 1 && (
                  <Polyline
                    positions={analysis.reportedTrail}
                    pathOptions={{
                      color: trailColor,
                      weight: isSelected ? 3.5 : 2,
                      opacity: isSelected ? 0.85 : 0.5,
                      dashArray: isSpoofed || isJammed ? '4, 6' : undefined,
                    }}
                  />
                )}

                {/* Physical Dead-Reckoning Estimate & Divergence Vector for Compromised Assets */}
                {showDeadReckoning && (isJammed || isSpoofed) && (
                  <>
                    {analysis.deadReckonedTrail.length > 1 && (
                      <Polyline
                        positions={analysis.deadReckonedTrail}
                        pathOptions={{
                          color: '#43654C',
                          weight: 2.5,
                          opacity: 0.75,
                        }}
                      />
                    )}
                    <Polyline
                      positions={[analysis.deadReckonedPosition, [lat, lng]]}
                      pathOptions={{
                        color: isJammed ? '#C2593F' : '#C88332',
                        weight: 2,
                        opacity: 0.9,
                        dashArray: '3, 5',
                      }}
                    >
                      <Tooltip sticky>
                        {vehicle.id} GNSS vs Physical Divergence: {analysis.divergenceKm} km
                      </Tooltip>
                    </Polyline>
                    <CircleMarker
                      center={analysis.deadReckonedPosition}
                      radius={7}
                      pathOptions={{
                        color: '#23211E',
                        fillColor: '#43654C',
                        fillOpacity: 0.95,
                        weight: 2,
                      }}
                    >
                      <Tooltip>
                        Physical Dead-Reckoned Est. ({vehicle.id}) — {analysis.divergenceKm} km from GNSS fix
                      </Tooltip>
                    </CircleMarker>
                  </>
                )}

                {/* Warning Pulse Radius Ring for Anomalies */}
                {(isJammed || isSpoofed) && (
                  <CircleMarker
                    center={[lat, lng]}
                    radius={isSelected ? 36 : 24}
                    pathOptions={{
                      color: isJammed ? '#C2593F' : '#C88332',
                      fillColor: isJammed ? '#C2593F' : '#C88332',
                      fillOpacity: 0.15,
                      weight: 1.5,
                      dashArray: '4, 4',
                    }}
                  />
                )}

                <Marker
                  position={[lat, lng]}
                  icon={createCustomMarkerIcon(vehicle.status, isSelected)}
                  eventHandlers={{
                    click: () => onSelectVehicle(vehicle),
                  }}
                >
                  <Popup className="editorial-map-popup">
                    <div className="p-1 min-w-[240px]">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-serif font-bold text-sm text-editorial-ink">
                          {vehicle.name}
                        </span>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                          vehicle.status === 'Normal'
                            ? 'bg-sage-100 text-sage-800'
                            : 'bg-terracotta-100 text-terracotta-800'
                        }`}>
                          {vehicle.status}
                        </span>
                      </div>

                      <div className="text-xs text-editorial-ink-secondary space-y-1 mb-3">
                        <div className="flex justify-between">
                          <span className="text-editorial-ink-muted">Corridor:</span>
                          <span className="font-medium">{vehicle.corridor}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-editorial-ink-muted">J1939 Speed:</span>
                          <span className="font-mono font-bold text-editorial-ink">
                            {vehicle.current_telemetry.engine.wheel_speed_kmh.toFixed(1)} km/h
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-editorial-ink-muted">GNSS Fix Speed:</span>
                          <span className={`font-mono font-bold ${
                            vehicle.status !== 'Normal' ? 'text-terracotta-700' : 'text-editorial-ink'
                          }`}>
                            {vehicle.current_telemetry.engine.speed_gps_kmh.toFixed(1)} km/h
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-editorial-ink-muted">Corridor Offset:</span>
                          <span className={`font-mono font-bold ${
                            analysis.isGeofenceBreached ? 'text-terracotta-700' : 'text-sage-700'
                          }`}>
                            {analysis.corridorDeviationKm} km {analysis.isGeofenceBreached ? '(BREACH)' : '(OK)'}
                          </span>
                        </div>
                        {(isJammed || isSpoofed) && (
                          <div className="flex justify-between">
                            <span className="text-editorial-ink-muted">DR Divergence:</span>
                            <span className="font-mono font-bold text-ochre-800">
                              {analysis.divergenceKm} km
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span className="text-editorial-ink-muted">Driver:</span>
                          <span>{vehicle.driver_name}</span>
                        </div>
                      </div>

                      <button
                        onClick={() => onSelectVehicle(vehicle)}
                        className="w-full py-1.5 px-3 bg-editorial-ink text-editorial-surface rounded-xl text-xs font-semibold flex items-center justify-center space-x-1 shadow-soft-xs hover:opacity-90"
                      >
                        <span>Open Forensic Inspector</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  </Popup>
                </Marker>
              </React.Fragment>
            );
          })}
        </MapContainer>

        {/* Anomaly & Geofence Alert Overlay Tag */}
        {(anomalyCount > 0 || geofenceBreachCount > 0) && (
          <div className="absolute top-3 right-3 z-[1000] flex flex-col items-end gap-1.5">
            {anomalyCount > 0 && (
              <div className="bg-editorial-surface/90 backdrop-blur-md px-3 py-1.5 rounded-2xl border border-terracotta-200 shadow-soft-md text-xs flex items-center space-x-2 text-terracotta-800">
                <span className="w-2 h-2 rounded-full bg-terracotta-600 animate-ping"></span>
                <span className="font-semibold">{anomalyCount} Active Cyber-Physical Threat{anomalyCount > 1 ? 's' : ''}</span>
              </div>
            )}
            {geofenceBreachCount > 0 && (
              <div className="bg-editorial-surface/90 backdrop-blur-md px-3 py-1 rounded-2xl border border-ochre-300 shadow-soft-sm text-[11px] flex items-center space-x-1.5 text-ochre-800 font-semibold">
                <ShieldAlert className="w-3.5 h-3.5 text-ochre-700" />
                <span>{geofenceBreachCount} Corridor Geofence Breach{geofenceBreachCount > 1 ? 'es' : ''}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
