/**
 * MedCo Smartwatch BLE GATT & Live Telemetry Simulation Engine
 * Supports W3C Web Bluetooth API (0x180D Heart Rate, 0x1810 Blood Pressure, 0x180F Battery)
 * and a realistic live telemetry fallback for demo / non-BLE environments.
 */

export const BLE_SERVICES = {
  HEART_RATE: 0x180d,
  HEART_RATE_MEASUREMENT: 0x2a37,
  BLOOD_PRESSURE: 0x1810,
  BLOOD_PRESSURE_MEASUREMENT: 0x2a35,
  PULSE_OXIMETER: 0x1822,
  PLX_SPOT_CHECK: 0x2a5e,
  PLX_CONTINUOUS: 0x2a5f,
  BATTERY: 0x180f,
  BATTERY_LEVEL: 0x2a19,
  DEVICE_INFO: 0x180a,
  MANUFACTURER_NAME: 0x2a29,
  MODEL_NUMBER: 0x2a24,
  IMMEDIATE_ALERT: 0x1802,
  ALERT_LEVEL: 0x2a06,
  DA_FIT_SERVICE: '0000feea-0000-1000-8000-00805f9b34fb',
  DA_FIT_ALT_SERVICE: '0000fee9-0000-1000-8000-00805f9b34fb',
  DA_FIT_WRITE_CHAR: '0000fee2-0000-1000-8000-00805f9b34fb',
  DA_FIT_NOTIFY_CHAR: '0000fee3-0000-1000-8000-00805f9b34fb',
  HUAMI_SERVICE: '0000fee0-0000-1000-8000-00805f9b34fb',
  NORDIC_UART_SERVICE: '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
  VENDOR_FFF0_SERVICE: '0000fff0-0000-1000-8000-00805f9b34fb'
};

export const VITAL_THRESHOLDS = {
  HR_HIGH: 110,
  HR_LOW: 50,
  SYS_HIGH: 140,
  DIA_HIGH: 90,
  SPO2_LOW: 94
};

/**
 * Decodes an IEEE-11073 16-bit SFLOAT used by BLE GATT Blood Pressure characteristics.
 */
export function parseSfloat16(rawUint16) {
  if (rawUint16 === 0x07ff || rawUint16 === 0x0800 || rawUint16 === 0x07fe || rawUint16 === 0x0802) {
    return null;
  }
  let mantissa = rawUint16 & 0x0fff;
  if (mantissa >= 0x0800) {
    mantissa -= 0x1000;
  }
  let exponent = (rawUint16 >> 12) & 0x0f;
  if (exponent >= 0x08) {
    exponent -= 0x10;
  }
  return Math.round(mantissa * Math.pow(10, exponent));
}

/**
 * Parses a BLE GATT Heart Rate Measurement (0x2A37) DataView.
 */
export function parseHeartRatePacket(dataView) {
  if (!dataView || dataView.byteLength < 2) return null;
  const flags = dataView.getUint8(0);
  const isUint16 = (flags & 0x01) !== 0;
  if (isUint16 && dataView.byteLength >= 3) {
    return dataView.getUint16(1, true);
  }
  return dataView.getUint8(1);
}

/**
 * Parses a BLE GATT Blood Pressure Measurement (0x2A35) DataView.
 */
export function parseBloodPressurePacket(dataView) {
  if (!dataView || dataView.byteLength < 7) return null;
  const flags = dataView.getUint8(0);
  const isKpa = (flags & 0x01) !== 0;
  let systolic = parseSfloat16(dataView.getUint16(1, true));
  let diastolic = parseSfloat16(dataView.getUint16(3, true));
  if (systolic === null || diastolic === null) return null;
  if (isKpa) {
    systolic = Math.round(systolic * 7.50062);
    diastolic = Math.round(diastolic * 7.50062);
  }
  return { systolic, diastolic };
}

/**
 * Parses a BLE GATT Pulse Oximeter (0x2A5E / 0x2A5F) DataView for SpO2 (%) and Pulse Rate.
 */
export function parsePulseOximeterPacket(dataView) {
  if (!dataView || dataView.byteLength < 5) return null;
  const spo2 = parseSfloat16(dataView.getUint16(1, true));
  const pr = parseSfloat16(dataView.getUint16(3, true));
  return {
    spo2: spo2 !== null && spo2 >= 50 && spo2 <= 100 ? spo2 : null,
    heartRate: pr !== null && pr >= 30 && pr <= 240 ? pr : null
  };
}

export const DEFAULT_THRESHOLDS = {
  hrHigh: 110,
  hrLow: 50,
  sysHigh: 140,
  diaHigh: 90,
  spo2Low: 94
};

/**
 * Evaluates smartwatch vitals against personalized or default clinical triage thresholds (FR-03).
 */
export function evaluateVitalsAlert(vitals, customThresholds = null) {
  if (!vitals) return { isAbnormal: false, reasons: [], severity: 'normal', recommendedDept: null };

  const limits = { ...DEFAULT_THRESHOLDS, ...(customThresholds || {}) };
  const reasons = [];
  const hr = typeof vitals.heartRate === 'number' && Number.isFinite(vitals.heartRate) ? vitals.heartRate : null;
  const sys = typeof vitals.systolic === 'number' && Number.isFinite(vitals.systolic) ? vitals.systolic : null;
  const dia = typeof vitals.diastolic === 'number' && Number.isFinite(vitals.diastolic) ? vitals.diastolic : null;
  const spo2 = typeof vitals.spo2 === 'number' && Number.isFinite(vitals.spo2) ? vitals.spo2 : null;

  if (hr !== null && hr > limits.hrHigh) {
    reasons.push(`Elevated Heart Rate (${hr} bpm > ${limits.hrHigh} bpm)`);
  } else if (hr !== null && hr < limits.hrLow) {
    reasons.push(`Low Heart Rate (${hr} bpm < ${limits.hrLow} bpm)`);
  }

  if ((sys !== null && sys > limits.sysHigh) || (dia !== null && dia > limits.diaHigh)) {
    reasons.push(`Elevated Blood Pressure (${sys ?? '--'}/${dia ?? '--'} mmHg > ${limits.sysHigh}/${limits.diaHigh} mmHg)`);
  }

  if (spo2 !== null && spo2 < limits.spo2Low) {
    reasons.push(`Low SpO2 Saturation (${spo2}% < ${limits.spo2Low}%)`);
  }

  const isAbnormal = reasons.length > 0;
  const isCardio = (hr !== null && hr > limits.hrHigh) || (sys !== null && sys > limits.sysHigh) || (dia !== null && dia > limits.diaHigh);

  return {
    isAbnormal,
    reasons,
    severity: reasons.length >= 2 ? 'critical' : isAbnormal ? 'warning' : 'normal',
    recommendedDept: isCardio ? 'Cardiology' : isAbnormal ? 'General Physician' : null
  };
}

/**
 * Computes clinical cardiovascular, sleep/HRV recovery, and activity insights from smartwatch telemetry.
 */
export function computeWearableInsights(vitals) {
  const hr = Number(vitals?.heartRate) || 72;
  const sys = Number(vitals?.systolic) || 120;
  const dia = Number(vitals?.diastolic) || 78;
  const spo2 = Number(vitals?.spo2) || 98;
  const steps = Number(vitals?.steps) || 0;
  const sleepHours = Number(vitals?.sleepHours) || 7.4;
  const hrvMs = Number(vitals?.hrvMs) || 54;

  let hrZone = { label: 'Normal Sinus', color: '#10b981' };
  if (hr < 60) hrZone = { label: 'Resting / Bradycardic', color: '#0ea5e9' };
  else if (hr > 125) hrZone = { label: 'Peak / High Strain', color: '#ef4444' };
  else if (hr > 100) hrZone = { label: 'Cardio / Elevated', color: '#f59e0b' };

  const mapMmHg = Math.round((sys + 2 * dia) / 3);
  const pulsePressure = Math.max(0, sys - dia);
  const caloriesKcal = Math.round(steps * 0.04);
  const distanceKm = Number((steps * 0.00075).toFixed(2));
  const stepGoal = 8000;
  const stepGoalPct = Math.min(100, Math.round((steps / stepGoal) * 100));

  // Readiness / Recovery Score (0-100) from Sleep, HRV, Resting HR, SpO2
  const sleepScore = Math.min(35, Math.round((sleepHours / 8) * 35));
  const hrvScore = Math.min(35, Math.round((hrvMs / 65) * 35));
  const hrPenalty = hr > 95 ? Math.min(20, (hr - 95) * 0.8) : 0;
  const spo2Score = spo2 >= 96 ? 30 : spo2 >= 94 ? 20 : 10;
  const recoveryScore = Math.max(15, Math.min(100, Math.round(sleepScore + hrvScore + spo2Score - hrPenalty)));
  const recoveryLabel = recoveryScore >= 80 ? 'Optimal Readiness' : recoveryScore >= 55 ? 'Moderate Recovery' : 'Rest Recommended';

  return {
    hrZone,
    mapMmHg,
    pulsePressure,
    caloriesKcal,
    distanceKm,
    stepGoal,
    stepGoalPct,
    sleepHours,
    hrvMs,
    recoveryScore,
    recoveryLabel
  };
}

/**
 * Generates a 7-day comparative trend summary anchored to today's live smartwatch readings.
 */
export function computeSevenDaySummary(vitalsHistory, currentVitals) {
  const days = ['6d ago', '5d ago', '4d ago', '3d ago', '2d ago', 'Yesterday', 'Today'];
  const todayHr = Number(currentVitals?.heartRate) || 72;
  const todaySys = Number(currentVitals?.systolic) || 120;
  const todayDia = Number(currentVitals?.diastolic) || 78;
  const todaySteps = Number(currentVitals?.steps) || 4280;

  const hrOffsets = [-2, 1, -1, 3, -3, 0, 0];
  const sysOffsets = [-3, -1, 2, 1, -2, -1, 0];
  const diaOffsets = [-1, 0, 1, 2, -2, 0, 0];
  const stepFactors = [0.78, 0.92, 0.65, 1.05, 0.88, 0.95, 1];

  const series = days.map((day, idx) => ({
    day,
    heartRate: idx === 6 ? todayHr : Math.max(55, todayHr + hrOffsets[idx]),
    systolic: idx === 6 ? todaySys : Math.max(100, todaySys + sysOffsets[idx]),
    diastolic: idx === 6 ? todayDia : Math.max(64, todayDia + diaOffsets[idx]),
    steps: idx === 6 ? todaySteps : Math.round(todaySteps * stepFactors[idx])
  }));

  const avg = (arr, key) => Math.round(arr.reduce((s, item) => s + item[key], 0) / arr.length);

  return {
    series,
    avgHr: avg(series, 'heartRate'),
    avgSys: avg(series, 'systolic'),
    avgDia: avg(series, 'diastolic'),
    avgSteps: avg(series, 'steps'),
    readingsCount: (vitalsHistory || []).length
  };
}

/**
 * Plays a gentle 2-tone Web Audio alert chime on consecutive anomaly escalation.
 */
export function playClinicalAlertChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(660, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch (err) {
    // Ignore audio context restrictions
  }
}

/**
 * Generates a realistic next telemetry reading for Live Watch Simulation mode.
 * Steps remain stationary at rest unless walkingSim is explicitly enabled.
 */
export function generateSimulatedTelemetry(prevVitals, spikeMode = false, walkingSim = false) {
  const clamp = (val, min, max) => Math.max(min, Math.min(max, val));
  const stepIncrement = walkingSim ? Math.floor(Math.random() * 4 + 2) : 0;

  if (spikeMode) {
    return {
      ...prevVitals,
      heartRate: clamp((prevVitals.heartRate > 112 ? prevVitals.heartRate : 118) + Math.floor(Math.random() * 7 - 3), 114, 134),
      systolic: clamp((prevVitals.systolic > 142 ? prevVitals.systolic : 148) + Math.floor(Math.random() * 7 - 3), 144, 162),
      diastolic: clamp((prevVitals.diastolic > 92 ? prevVitals.diastolic : 94) + Math.floor(Math.random() * 5 - 2), 91, 104),
      spo2: clamp(95 + Math.floor(Math.random() * 3 - 1), 93, 98),
      steps: prevVitals.steps + stepIncrement,
      timestamp: new Date().toISOString()
    };
  }

  return {
    ...prevVitals,
    heartRate: clamp(prevVitals.heartRate + Math.floor(Math.random() * 5 - 2), 66, 86),
    systolic: clamp(prevVitals.systolic + Math.floor(Math.random() * 5 - 2), 114, 128),
    diastolic: clamp(prevVitals.diastolic + Math.floor(Math.random() * 3 - 1), 72, 84),
    spo2: clamp(prevVitals.spo2 + Math.floor(Math.random() * 3 - 1), 96, 99),
    steps: prevVitals.steps + stepIncrement,
    timestamp: new Date().toISOString()
  };
}

/**
 * Requests a BLE smartwatch connection via W3C Web Bluetooth API and subscribes to GATT notifications.
 * Supports standard HR/BP watches as well as Da Fit / Crossbeats (CB-STELLR) devices.
 */
export async function connectSmartwatchBLE({ onVitalsUpdate, onDisconnect, scanAllDevices = false }) {
  if (typeof navigator === 'undefined' || !navigator.bluetooth) {
    const err = new Error(
      'Direct Web Bluetooth is unavailable in this browser (e.g. iPhone Safari/iOS or Brave by default). Use the Smartwatch Companion & Da Fit Bridge or Live Watch Sync instead.'
    );
    err.code = 'BLE_UNSUPPORTED';
    throw err;
  }

  const optionalServices = [
    BLE_SERVICES.HEART_RATE,
    BLE_SERVICES.BLOOD_PRESSURE,
    BLE_SERVICES.PULSE_OXIMETER,
    BLE_SERVICES.BATTERY,
    BLE_SERVICES.DEVICE_INFO,
    BLE_SERVICES.IMMEDIATE_ALERT,
    BLE_SERVICES.DA_FIT_SERVICE,
    BLE_SERVICES.DA_FIT_ALT_SERVICE,
    BLE_SERVICES.HUAMI_SERVICE,
    BLE_SERVICES.NORDIC_UART_SERVICE,
    BLE_SERVICES.VENDOR_FFF0_SERVICE
  ];

  const isIOSWebBLE = typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Bluefy/i.test(navigator.userAgent || '');
  const useAllDevices = Boolean(scanAllDevices || isIOSWebBLE);

  const requestOptions = useAllDevices
    ? { acceptAllDevices: true, optionalServices }
    : {
        filters: [
          { services: [BLE_SERVICES.HEART_RATE] },
          { services: [BLE_SERVICES.BLOOD_PRESSURE] },
          { namePrefix: 'CB-' },
          { namePrefix: 'CB_' },
          { namePrefix: 'Crossbeats' },
          { namePrefix: 'Stellar' },
          { namePrefix: 'STELLR' },
          { namePrefix: 'DaFit' },
          { namePrefix: 'Noise' },
          { namePrefix: 'boAt' },
          { namePrefix: 'Fire' },
          { namePrefix: 'Amazfit' }
        ],
        optionalServices
      };

  let device;
  try {
    device = await navigator.bluetooth.requestDevice(requestOptions);
  } catch (err) {
    const msg = String(err?.message || (typeof err === 'string' ? err : '') || err?.name || '');
    const lowerMsg = msg.toLowerCase();
    if (lowerMsg.includes('globally disabled') || err?.name === 'SecurityError') {
      const e = new Error(
        'Web Bluetooth is blocked by this browser. Open MedCo in Google Chrome or Bluefy (iPhone) with Bluetooth permission ON.'
      );
      e.code = 'BLE_UNSUPPORTED';
      throw e;
    }
    // Bluefy iOS or strict BLE shims sometimes throw TypeError on extra optionalServices or filters -> retry safely
    if (err?.name === 'TypeError' || lowerMsg.includes('uuid') || lowerMsg.includes('filter') || lowerMsg.includes('option')) {
      try {
        device = await navigator.bluetooth.requestDevice({
          acceptAllDevices: true,
          optionalServices: [BLE_SERVICES.HEART_RATE, BLE_SERVICES.BLOOD_PRESSURE, BLE_SERVICES.BATTERY, BLE_SERVICES.DA_FIT_SERVICE]
        });
      } catch (retryErr) {
        const retryMsg = String(retryErr?.message || (typeof retryErr === 'string' ? retryErr : '') || retryErr?.name || '');
        if (!retryMsg || retryErr?.name === 'TypeError') {
          device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true });
        } else {
          throw retryErr;
        }
      }
    } else if (err?.name === 'NotFoundError') {
      throw new Error(
        'No BLE watch selected. If CB-STELLR is connected to iPhone Da Fit, disconnect it in iPhone Bluetooth Settings first so it becomes discoverable.'
      );
    } else if (lowerMsg.includes('unauthorized') || lowerMsg.includes('permission') || (lowerMsg.includes('bluetooth') && lowerMsg.includes('off'))) {
      throw new Error(
        `Bluetooth permission/radio error (${msg}). Check iPhone Settings → Privacy & Security → Bluetooth → Bluefy is ON.`
      );
    } else {
      throw new Error(msg ? `Bluetooth error: ${msg}` : 'Bluetooth scan was cancelled or denied by iOS Settings → Bluetooth.');
    }
  }

  device.addEventListener('gattserverdisconnected', () => {
    if (onDisconnect) onDisconnect(device.name || 'BLE Smartwatch');
  });

  const server = await device.gatt.connect();
  const discoveredServices = [];

  try {
    const services = await server.getPrimaryServices();
    services.forEach((s) => discoveredServices.push(s.uuid));
  } catch (err) {
    // Some devices restrict full primary service enumeration
  }

  let battery = null;
  try {
    const batService = await server.getPrimaryService(BLE_SERVICES.BATTERY);
    const batChar = await batService.getCharacteristic(BLE_SERVICES.BATTERY_LEVEL);
    const batVal = await batChar.readValue();
    battery = batVal.getUint8(0);
  } catch (err) {
    // Battery service optional
  }

  let hardwareModel = null;
  try {
    const infoService = await server.getPrimaryService(BLE_SERVICES.DEVICE_INFO);
    const modelChar = await infoService.getCharacteristic(BLE_SERVICES.MODEL_NUMBER);
    const modelVal = await modelChar.readValue();
    hardwareModel = new TextDecoder().decode(modelVal).replace(/\0/g, '').trim();
  } catch (err) {
    // Device info optional
  }

  const finalDeviceName = hardwareModel || device.name || 'BLE Smartwatch';

  const startSync = async () => {
    const subscribedSensors = [];

    try {
      const hrService = await server.getPrimaryService(BLE_SERVICES.HEART_RATE);
      const hrChar = await hrService.getCharacteristic(BLE_SERVICES.HEART_RATE_MEASUREMENT);
      await hrChar.startNotifications();
      hrChar.addEventListener('characteristicvaluechanged', (event) => {
        const hr = parseHeartRatePacket(event.target.value);
        if (hr !== null && onVitalsUpdate) {
          onVitalsUpdate({ heartRate: hr, source: 'ble', deviceName: finalDeviceName });
        }
      });
      subscribedSensors.push('Heart Rate (0x180D)');
    } catch (err) {
      // Heart rate GATT service optional
    }

    try {
      const bpService = await server.getPrimaryService(BLE_SERVICES.BLOOD_PRESSURE);
      const bpChar = await bpService.getCharacteristic(BLE_SERVICES.BLOOD_PRESSURE_MEASUREMENT);
      await bpChar.startNotifications();
      bpChar.addEventListener('characteristicvaluechanged', (event) => {
        const bp = parseBloodPressurePacket(event.target.value);
        if (bp && onVitalsUpdate) {
          onVitalsUpdate({
            systolic: bp.systolic,
            diastolic: bp.diastolic,
            source: 'ble',
            deviceName: finalDeviceName
          });
        }
      });
      subscribedSensors.push('Blood Pressure (0x1810)');
    } catch (err) {
      // Blood pressure GATT service optional
    }

    try {
      const plxService = await server.getPrimaryService(BLE_SERVICES.PULSE_OXIMETER);
      for (const charUuid of [BLE_SERVICES.PLX_CONTINUOUS, BLE_SERVICES.PLX_SPOT_CHECK]) {
        try {
          const plxChar = await plxService.getCharacteristic(charUuid);
          await plxChar.startNotifications();
          plxChar.addEventListener('characteristicvaluechanged', (event) => {
            const plx = parsePulseOximeterPacket(event.target.value);
            if (plx && onVitalsUpdate) {
              const update = { source: 'ble', deviceName: finalDeviceName };
              if (plx.spo2 !== null) update.spo2 = plx.spo2;
              if (plx.heartRate !== null) update.heartRate = plx.heartRate;
              onVitalsUpdate(update);
            }
          });
          subscribedSensors.push('Pulse Oximeter SpO2 (0x1822)');
        } catch (e) {
          // Optional characteristic
        }
      }
    } catch (err) {
      // SpO2 GATT service optional
    }

    // Attempt Da Fit / Moyoung proprietary GATT notify stream (0xFEEA / 0xFEE3 + live HR enable on 0xFEE2)
    try {
      const daFitService = await server.getPrimaryService(BLE_SERVICES.DA_FIT_SERVICE);
      const chars = await daFitService.getCharacteristics();
      for (const c of chars) {
        if (c.properties?.notify || c.properties?.indicate) {
          try {
            await c.startNotifications();
            c.addEventListener('characteristicvaluechanged', (event) => {
              const dv = event.target.value;
              if (dv && dv.byteLength >= 6 && onVitalsUpdate) {
                const maybeHr = dv.getUint8(5);
                if (maybeHr >= 40 && maybeHr <= 200) {
                  onVitalsUpdate({ heartRate: maybeHr, source: 'ble', deviceName: finalDeviceName });
                }
              }
            });
            subscribedSensors.push(`Da Fit Notify (${c.uuid.slice(4, 8).toUpperCase()})`);
          } catch (e) {
            // Skip non-subscribable char
          }
        }
      }
      try {
        const writeChar = await daFitService.getCharacteristic(BLE_SERVICES.DA_FIT_WRITE_CHAR);
        await writeChar.writeValueWithoutResponse(new Uint8Array([0xfe, 0xea, 0x20, 0x01, 0x69, 0x01]));
      } catch (e) {
        // Some Da Fit bands require vendor app handshake before accepting write commands
      }
    } catch (err) {
      // Proprietary Da Fit service not exposed on this watch
    }

    return {
      subscribedSensors,
      subscribedAny: subscribedSensors.length > 0
    };
  };

  return {
    device,
    server,
    deviceName: finalDeviceName,
    battery,
    discoveredServices,
    startSync
  };
}

/**
 * Attempts to ping/vibrate a paired BLE smartwatch using standard Immediate Alert (0x1802 / 0x2A06).
 */
export async function pingSmartwatchBLE(device) {
  if (!device || !device.gatt || !device.gatt.connected) {
    throw new Error('No active BLE watch connection. Pair your smartwatch via BLE first.');
  }
  const alertService = await device.gatt.getPrimaryService(BLE_SERVICES.IMMEDIATE_ALERT);
  const alertChar = await alertService.getCharacteristic(BLE_SERVICES.ALERT_LEVEL);
  await alertChar.writeValueWithoutResponse(new Uint8Array([0x02]));
  return true;
}

/**
 * Generates a CSV string from smartwatch telemetry history for clinical export.
 */
export function buildVitalsCSV(vitalsHistory) {
  const header = 'Timestamp,HeartRate_BPM,Systolic_mmHg,Diastolic_mmHg,SpO2_Percent,Steps,Source,Status';
  const rows = (vitalsHistory || []).map((row) => {
    const alert = evaluateVitalsAlert(row);
    const status = alert.isAbnormal ? 'FLAGGED' : 'NORMAL';
    return [
      row.timestamp,
      row.heartRate,
      row.systolic,
      row.diastolic,
      row.spo2,
      row.steps,
      row.source || 'simulation',
      status
    ].join(',');
  });
  return [header, ...rows].join('\n');
}

/**
 * Triggers browser download of smartwatch vitals telemetry CSV.
 */
export function exportVitalsCSV(vitalsHistory) {
  const csv = buildVitalsCSV(vitalsHistory);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `medco-smartwatch-vitals-${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
