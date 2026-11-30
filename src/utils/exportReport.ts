import { Vehicle, IncidentAlert } from '../types/telematics';
import { LLMTriageResult } from '../services/llmTriaging';
import { analyzeVehicleTrails } from './geofences';

export function exportVehicleIncidentReportCsv(
  vehicle: Vehicle,
  alert?: IncidentAlert,
  llmBriefing?: LLMTriageResult | null
) {
  const headers = [
    'Timestamp (UTC)',
    'Event ID',
    'Vehicle ID',
    'VIN',
    'Driver',
    'Cargo Type',
    'Cargo Value (USD)',
    'J1939 Wheel Speed (km/h)',
    'GNSS Reported Speed (km/h)',
    'Speed Delta (km/h)',
    'Engine RPM',
    'Odometer (km)',
    'Latitude',
    'Longitude',
    'HDOP',
    'Satellites Visible',
    'Bus Voltage (V)',
    'Anomaly Status',
    'Risk Score (0-100)'
  ];

  const rows = vehicle.history.map((packet) => [
    `"${packet.timestamp_utc}"`,
    `"${packet.event_id}"`,
    `"${vehicle.id}"`,
    `"${vehicle.vin}"`,
    `"${vehicle.driver_name}"`,
    `"${vehicle.cargo_type}"`,
    vehicle.cargo_value_usd,
    packet.engine.wheel_speed_kmh.toFixed(1),
    packet.engine.speed_gps_kmh.toFixed(1),
    packet.calculated_speed_delta_kmh.toFixed(1),
    packet.engine.engine_rpm,
    packet.engine.odometer_km.toFixed(1),
    packet.location.latitude.toFixed(6),
    packet.location.longitude.toFixed(6),
    packet.location.hdop.toFixed(2),
    packet.location.satellites_visible,
    packet.device.external_power_volts.toFixed(1),
    `"${packet.anomaly_flags.is_jammed ? 'JAMMED' : packet.anomaly_flags.is_spoofed ? 'SPOOFED' : packet.anomaly_flags.is_power_tampered ? 'TAMPERED' : 'NORMAL'}"`,
    packet.anomaly_risk_score
  ]);

  let csvContent = `data:text/csv;charset=utf-8,`;
  csvContent += `# TELEMATICSSHIELD INCIDENT FORENSIC DOSSIER\n`;
  csvContent += `# Vehicle: ${vehicle.name} | Status: ${vehicle.status} | Generated: ${new Date().toISOString()}\n`;
  if (alert) {
    csvContent += `# Incident: ${alert.threat_type} | Headline: ${alert.headline}\n`;
  }
  if (llmBriefing) {
    csvContent += `# AI Threat Assessment: ${llmBriefing.threat_classification}\n`;
    csvContent += `# Physical Explanation: ${llmBriefing.kinematic_explanation.replace(/\n/g, ' ')}\n`;
  }
  csvContent += `# ------------------------------------------------------------\n`;
  csvContent += headers.join(',') + '\n';
  rows.forEach((row) => {
    csvContent += row.join(',') + '\n';
  });

  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `incident_forensics_${vehicle.id.toLowerCase()}_${Date.now()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportFleetSummaryJson(vehicles: Vehicle[], alerts: IncidentAlert[]) {
  const payload = {
    generated_at: new Date().toISOString(),
    system: 'TelematicsShield Cyber-Physical Fleet SOC',
    total_vehicles: vehicles.length,
    active_threats: vehicles.filter((v) => v.status !== 'Normal').length,
    vehicles: vehicles.map((v) => ({
      id: v.id,
      name: v.name,
      vin: v.vin,
      driver: v.driver_name,
      cargo: v.cargo_type,
      status: v.status,
      current_telemetry: v.current_telemetry,
      history_packet_count: v.history.length,
    })),
    incidents: alerts,
  };

  const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(payload, null, 2))}`;
  const link = document.createElement('a');
  link.setAttribute('href', jsonString);
  link.setAttribute('download', `fleet_forensics_snapshot_${Date.now()}.json`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function exportVehiclePrintableDossier(
  vehicle: Vehicle,
  alert?: IncidentAlert,
  llmBriefing?: LLMTriageResult | null
) {
  const trailAnalysis = analyzeVehicleTrails(vehicle);
  const recentPackets = vehicle.history.slice(-15);
  const generatedAt = new Date().toISOString();
  const completedSops = new Set(alert?.completed_sops ?? []);

  const sopRows = (alert?.sop_actions ?? llmBriefing?.recommended_sop ?? [])
    .map((sop, idx) => {
      const done = completedSops.has(idx);
      return `<li><span class="badge ${done ? 'badge-ok' : 'badge-warn'}">${done ? 'DONE' : 'PENDING'}</span> ${escapeHtml(sop)}</li>`;
    })
    .join('');

  const noteRows = (alert?.dispatcher_notes ?? [])
    .map(
      (n) =>
        `<li><strong>${escapeHtml(n.author)}</strong> (${escapeHtml(new Date(n.timestamp_utc).toLocaleString())}): ${escapeHtml(n.text)}</li>`
    )
    .join('');

  const packetRows = recentPackets
    .map(
      (p) => `
      <tr>
        <td>${escapeHtml(new Date(p.timestamp_utc).toLocaleTimeString())}</td>
        <td>${p.engine.wheel_speed_kmh.toFixed(1)}</td>
        <td>${p.engine.speed_gps_kmh.toFixed(1)}</td>
        <td>${p.calculated_speed_delta_kmh.toFixed(1)}</td>
        <td>${p.location.hdop.toFixed(1)}</td>
        <td>${p.location.satellites_visible}</td>
        <td>${p.device.external_power_volts.toFixed(1)}V</td>
        <td>${p.anomaly_risk_score}</td>
      </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>TelematicsShield Forensic Dossier — ${escapeHtml(vehicle.id)}</title>
  <style>
    body { font-family: Georgia, serif; background: #FAF8F5; color: #23211E; margin: 32px; line-height: 1.5; }
    h1, h2, h3 { margin: 0 0 8px 0; }
    .mono { font-family: 'Courier New', monospace; font-size: 12px; }
    .meta { color: #544E48; font-size: 13px; margin-bottom: 20px; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 20px; }
    .card { background: #FFFFFF; border: 1px solid #E2DDD4; border-radius: 14px; padding: 12px 14px; }
    .label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #78716A; font-family: sans-serif; }
    .val { font-size: 18px; font-weight: bold; margin-top: 4px; }
    .section { background: #FFFFFF; border: 1px solid #E2DDD4; border-radius: 14px; padding: 16px; margin-bottom: 16px; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 10px; font-family: sans-serif; font-weight: bold; }
    .badge-ok { background: #EBF2ED; color: #43654C; }
    .badge-warn { background: #FDF1EC; color: #C2593F; }
    table { width: 100%; border-collapse: collapse; font-family: 'Courier New', monospace; font-size: 11px; margin-top: 8px; }
    th, td { border-bottom: 1px solid #EAE5DC; padding: 6px 8px; text-align: left; }
    th { background: #F5F2EC; font-family: sans-serif; font-size: 10px; text-transform: uppercase; }
    @media print { body { margin: 16px; background: #FFFFFF; } .no-print { display: none; } }
  </style>
</head>
<body>
  <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:16px;">
    <div>
      <h1>TelematicsShield Forensic Evidence Dossier</h1>
      <div class="meta">Generated: ${escapeHtml(generatedAt)} • Vehicle: <strong>${escapeHtml(vehicle.name)}</strong> (${escapeHtml(vehicle.id)}) • VIN: <span class="mono">${escapeHtml(vehicle.vin)}</span></div>
    </div>
    <button class="no-print" onclick="window.print()" style="padding:8px 14px;border-radius:10px;border:1px solid #23211E;background:#23211E;color:#FAF8F5;cursor:pointer;font-weight:bold;">Print / Save PDF</button>
  </div>

  <div class="grid">
    <div class="card"><div class="label">Asset Status & Case</div><div class="val">${escapeHtml(vehicle.status)} (${escapeHtml(alert?.case_status ?? 'Open')})</div></div>
    <div class="card"><div class="label">Cargo Exposure</div><div class="val">$${vehicle.cargo_value_usd.toLocaleString()}</div><div class="meta" style="margin:2px 0 0">${escapeHtml(vehicle.cargo_type)}</div></div>
    <div class="card"><div class="label">Geospatial Integrity</div><div class="val">${trailAnalysis.divergenceKm} km Divergence</div><div class="meta" style="margin:2px 0 0">Corridor Offset: ${trailAnalysis.corridorDeviationKm} km</div></div>
  </div>

  ${
    alert
      ? `<div class="section">
          <h3>Incident Summary: ${escapeHtml(alert.threat_type)}</h3>
          <p><strong>${escapeHtml(alert.headline)}</strong></p>
          <p>${escapeHtml(alert.physical_evidence)}</p>
          <div class="mono">${escapeHtml(alert.kinematic_delta)}</div>
        </div>`
      : ''
  }

  ${
    llmBriefing
      ? `<div class="section">
          <h3>AI Threat Intelligence (${escapeHtml(llmBriefing.source)})</h3>
          <p><strong>Classification:</strong> ${escapeHtml(llmBriefing.threat_classification)}</p>
          <p>${escapeHtml(llmBriefing.kinematic_explanation)}</p>
          <p><strong>Regulatory Impact:</strong> ${escapeHtml(llmBriefing.regulatory_impact)}</p>
        </div>`
      : ''
  }

  ${
    sopRows || noteRows
      ? `<div class="section">
          <h3>Dispatcher SOP & Case Audit Log</h3>
          ${sopRows ? `<ul>${sopRows}</ul>` : ''}
          ${noteRows ? `<h4>Operator Notes</h4><ul>${noteRows}</ul>` : '<p class="meta">No dispatcher notes recorded yet.</p>'}
        </div>`
      : ''
  }

  <div class="section">
    <h3>Telemetry Forensic Trace (Last ${recentPackets.length} Packets)</h3>
    <table>
      <thead>
        <tr><th>Time</th><th>Wheel km/h</th><th>GNSS km/h</th><th>Delta</th><th>HDOP</th><th>Sats</th><th>Bus V</th><th>Risk</th></tr>
      </thead>
      <tbody>${packetRows}</tbody>
    </table>
  </div>
  <script>setTimeout(function(){ window.print(); }, 250);</script>
</body>
</html>`;

  const win = window.open('', '_blank', 'noopener,noreferrer');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  } else {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `forensic_dossier_${vehicle.id.toLowerCase()}_${Date.now()}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
}
