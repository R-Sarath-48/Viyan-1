// Reference data for the Team hub. Edit freely, but keep each code (R01, G01 …): saved answers are linked to it.
// [code, rule, source: "2027" = published for this edition, "Earlier" = older guideline, confirm it, owner slots, planned proof]
export const RULES = [
  ["R01", "Mass 1.0 kg, plus or minus 0.05 kg", "2027", "M1", "Weigh, W11"],
  ["R02", "Maximum 0.15 m diameter and 0.40 m height", "2027", "M1", "Measure, W11"],
  ["R03", "Launch to 1,000 m, plus or minus 100 m", "2027", "E2", "Simulation, W10"],
  ["R04", "Descent control system opens at 600 m", "2027", "M2, E2, E3", "Vacuum and drop, W12-13"],
  ["R05", "CanSat remains intact for the whole mission", "2027", "M1, M2", "Drop, W7 and W13"],
  ["R06", "Data sent to the ground station by telemetry link", "2027", "C1, C2", "Field test, W7 and W13"],
  ["R07", "Safe descent at 2 to 5 m/s. Published under the rocket stream", "2027", "M2", "Drop, W5 and W13"],
  ["R08", "Two descent stages, the first opening just after ejection", "Earlier", "M2", "Drop, W7"],
  ["R09", "Mechanical gyro for stabilisation, with spin rate in telemetry", "Earlier", "E3", "Swivel test, W6 and W8"],
  ["R10", "Stage 1 descent of 20 m/s, plus or minus 5 m/s", "Earlier", "M2", "Drop, W5"],
  ["R11", "No explosive or pyrotechnic device", "Earlier", "M2", "Inspection, W3"],
  ["R12", "Survive 15 g launch and 30 g shock", "Earlier", "M1", "Test, W12"],
  ["R13", "Electronics enclosed and hard-mounted", "Earlier", "M1", "Inspection, W11"],
  ["R14", "Outside power switch with light or sound", "Earlier", "E1", "Demo, W7"],
  ["R15", "Two hours on the pad plus flight time", "Earlier", "E1", "Runtime, W11"],
  ["R16", "Metal-can cells. LiPo not allowed", "Earlier", "E1", "Inspection, W2"],
  ["R17", "Battery change in under one minute, no spring contacts", "Earlier", "E1, M1", "Timed drill, W15"],
  ["R18", "Audio beacon of at least 92 dB", "Earlier", "E3", "Sound test, W5"],
  ["R19", "Telemetry at 1 Hz or faster, ASCII, comma-separated", "Earlier", "C1", "Test, W5"],
  ["R20", "Radio silent until commanded, and no broadcast mode", "Earlier", "C1", "20 boots, W3"],
  ["R21", "Network ID set to the team number", "Earlier", "C1", "Inspection, W1"],
  ["R22", "Time, packet count and state survive reset", "Earlier", "E2, C1", "20 resets, W6"],
  ["R23", "All data saved on the onboard SD card", "Earlier", "E2", "Log, W3"],
  ["R24", "GNSS receiver, NavIC preferred", "Earlier", "E3", "Outdoor test, W1"],
  ["R25", "Ground station plots every field in real time", "Earlier", "C2", "Demo, W5"],
  ["R26", "Ground station runs two hours on battery", "Earlier", "C2", "Test, W6"],
  ["R27", "CSV named Flight_<TEAM_ID>.csv, handed over on USB", "Earlier", "C2", "Drill, W15"],
  ["R28", "Team ID, phone and email marked in required languages", "Earlier", "M1", "Inspection, W10"],
  ["R29", "Bright colour: fluorescent pink, red or orange", "Earlier", "M1", "Inspection, W10"],
  ["R30", "CanSat cost not above Rs 1,00,000", "Earlier", "P1", "Invoices, W16"]
];

// [code, owner slot, check]
export const GONOGO = [
  ["G01", "P1", "Team ID, documents and permission are complete"],
  ["G02", "P1", "Rocket team and organiser have cleared the CanSat"],
  ["G03", "M1", "Mass is 0.95 to 1.05 kg and the CanSat slides freely"],
  ["G04", "M1", "Every screw is tight and paint-marked"],
  ["G05", "M2", "Stage 1 and stage 2 are packed and checked by two people"],
  ["G06", "M2", "Opening mechanism is closed, armed only when told"],
  ["G07", "E1", "Battery is charged, locked and above the launch limit"],
  ["G08", "E1", "Outside switch and indicator work"],
  ["G09", "E2", "Final software version, sensors calibrated, altitude near 0 m"],
  ["G10", "E2", "SD card is logging and state is LAUNCH_PAD"],
  ["G11", "E3", "GNSS fix is valid, cameras are recording, gyro guard is fitted"],
  ["G12", "C1", "Correct network ID, commands echo, loss is within limit"],
  ["G13", "C2", "All plots live, CSV growing, backup laptop ready"],
  ["G14", "C2", "Recovery team has map, phone and radio contact"]
];

// [code, group, target grams, owner]
export const MASS = [
  ["body", "Body, mounts and guard", 300, "M1"],
  ["descent", "Stage 1, stage 2 and opening mechanism", 180, "M2"],
  ["battery", "Battery and holder", 140, "E1"],
  ["avionics", "PCB, sensors, radio and harness", 130, "E1, C1"],
  ["devices", "Gyro, actuator, cameras and buzzer", 150, "E3"],
  ["ballast", "Margin or secured ballast", 100, "P1"],
];
export const MASS_LIMIT = [950, 1050]; // 1.0 kg ± 0.05 kg
export const COST_LIMIT = 100000;      // Rs, from an earlier edition: confirm for 2027

export const STATES = ["BOOT", "TEST_MODE", "LAUNCH_PAD", "ASCENT", "ROCKET_DEPLOY", "DESCENT", "AEROBRAKE_RELEASE", "IMPACT"];
// Telemetry field order (task guide, page 9). type: num, int, text, time, vec3, state, any
export const FIELDS = [
  ["team", "Team ID", "text"], ["time", "Time since power-up (s)", "num", 0, 100000], ["count", "Packet count", "int", 0, 1e7],
  ["alt", "Altitude (m)", "num", -100, 2000], ["press", "Pressure (Pa)", "num", 60000, 110000], ["temp", "Temperature (°C)", "num", -20, 85],
  ["volt", "Battery voltage (V)", "num", 0, 20], ["gtime", "GNSS time (UTC)", "time"], ["lat", "GNSS latitude", "num", -90, 90],
  ["lon", "GNSS longitude", "num", -180, 180], ["galt", "GNSS altitude (m)", "num", -500, 5000], ["sats", "GNSS satellites", "int", 0, 60],
  ["acc", "Accelerometer (x;y;z)", "vec3"], ["gyro", "Gyro spin rate (deg/s)", "num", -1e6, 1e6], ["state", "Flight state", "state"], ["opt", "Optional data", "any"],
];
