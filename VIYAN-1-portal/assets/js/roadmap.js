// VIYAN-1 16-week plan carried over from the original roadmap page.
// Used to seed the database (scripts/make_seed.mjs) and for demo mode.
// After seeding, tasks live in Supabase and are edited from the admin page.

// The 7 slots the 16-week plan was written for. Extra slots are added on the admin page (Team tab) and live in the database.
export const PLAN_SLOTS = [
  { slot: "P1", name: "Coordinator", role: "Project coordinator + system design", subsystem: "Systems", color: "#c9d4ff" },
  { slot: "M1", name: "Mech A", role: "Mechanical: structure, nose cone, container", subsystem: "Mechanical", color: "#2dd4bf" },
  { slot: "M2", name: "Mech B", role: "Mechanical: parachutes, release and descent", subsystem: "Mechanical", color: "#2dd4bf" },
  { slot: "E1", name: "Elec A", role: "Electronics: PCB, power, harness", subsystem: "Electronics", color: "#60a5fa" },
  { slot: "E2", name: "Elec B", role: "Firmware: sensors, state machine, logging", subsystem: "Firmware", color: "#a78bfa" },
  { slot: "E3", name: "Elec C", role: "Firmware: mechanisms, cameras, steering", subsystem: "Firmware", color: "#a78bfa" },
  { slot: "C1", name: "Comms", role: "Communication: radio, antenna, ground station", subsystem: "Communication", color: "#fb923c" },
];

// Live list used by every page: starts as the 7 plan slots, replaced by the database list with applySlots()
export const SLOTS = PLAN_SLOTS.slice();
const SUBSYSTEM_COLORS = { Systems: "#c9d4ff", Mechanical: "#2dd4bf", Electronics: "#60a5fa", Firmware: "#a78bfa", Communication: "#fb923c" };
export function applySlots(rows) {
  if (!rows?.length) return;
  SLOTS.splice(0, SLOTS.length, ...rows.map(r => ({ slot: r.slot, name: r.default_name || r.slot, role: r.role || "", subsystem: r.subsystem || "", color: SUBSYSTEM_COLORS[r.subsystem] || "#97a3c7" })));
}

export const SUBSYSTEMS = ["Systems", "Mechanical", "Electronics", "Firmware", "Communication"];

// [name, color, firstWeek, lastWeek]
export const PHASES = [
  ["Learn and concept", "#7aa7ff", 1, 2],
  ["Design and PDR", "#4f7dff", 3, 4],
  ["Prototype and CDR", "#2dd4bf", 5, 9],
  ["Build and test", "#fb923c", 10, 13],
  ["Harden and fly", "#f43f5e", 14, 16],
];

// [week, name] — planned review gates from the original plan (official dates not published yet)
export const GATES = [
  [2, "Concept frozen"],
  [4, "PDR submitted"],
  [7, "First integrated drop"],
  [9, "CDR submitted"],
  [12, "Environmental tests passed"],
  [13, "Flight test passed"],
  [16, "Flight readiness"],
];

export const START_DATE = "2027-01-04"; // Monday of week 1
export const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// [title, phaseIndex, teamGoal, [ [deliverable, "Mon|Tue|Wed|Thu|Fri|Sat"] x7 in SLOTS order ]]
export const WEEKS = [
["Foundations and rules",0,"Everyone can build, read and send data from their own subsystem",[
["Requirements list v1: every rule with an ID, owner and verify method","Get the IN-SPACe CAN-7USAT guidelines; set up shared drive and GitHub|Read rules together; underline every 'shall'|Build requirement table: ID, subsystem, analysis/inspect/test/demo|Set up task board and the daily 15-min standup|Study a past CanSat PDR and CDR end to end|Saturday demo: assign an owner to every requirement"],
["Envelope drawing: container and payload dimensions from the rules","Learn Fusion 360 or Onshape: sketches, parts, assemblies|Study rocket payload bay interface and clearances|List structural rules: size, mass, 30 g shock, 15 g vibration|Sketch three structure concepts on paper|Learn print materials: PLA, PETG, ASA, ABS, TPU|Saturday demo: envelope CAD with every key dimension"],
["Descent calculator sheet: chute area vs mass vs speed","Learn drag, Cd and terminal velocity|Build Mg = ½ρCdV²A calculator in a spreadsheet|Compare round, cross, conical and triangle chutes|Study release mechanisms used by past teams|List release options: servo latch, pin pull, rack and pinion|Saturday demo: calculator gives area for target speeds"],
["Power and interface needs + candidate parts list","Read battery, switch and power indicator rules|Compare ESP32, STM32 and Teensy dev boards|Learn buck vs LDO regulators and 18650 cells|Draft block diagram: MCU, sensors, radio, power|Learn KiCad: schematic, footprints, PCB|Saturday demo: parts list with price and local stock"],
["Live altitude from a barometer on a dev board","Install PlatformIO, learn Git basics|Blink, serial print, millis() timing|Run I²C scanner; wire barometer breakout|Read pressure and temperature; convert to altitude|Study barometric formula and noise filtering|Saturday demo: altitude on serial plotter"],
["IMU drives a servo on the bench","Set up toolchain and clone team repo|Drive a servo with PWM; find safe end angles|Read accelerometer and gyro over I²C|Read GPS NMEA with TinyGPS++|Study camera modules and how to trigger recording|Saturday demo: tilt the IMU, servo follows"],
["Two radios exchange packets on the bench","Read telemetry and radio rules|Learn XBee or LoRa and the config tool|Pair two radios: network ID set, unicast only|Send a counter at 1 Hz; measure lost packets|Read the serial port in Python with pyserial|Saturday demo: packets saved to CSV on a laptop"]]],
["Concept selection",0,"Mission concept frozen: CONOPS plus one chosen configuration",[
["CONOPS diagram + concept trade matrix","Draw mission timeline launch to landing|Define states and the event that ends each one|Run weighted trade matrix with all leads|Create mass and cost budget sheets with targets|Start risk register: top 15 risks|Saturday demo: concept review; freeze the baseline"],
["Two structure concepts in CAD","Model concept A: rods and plates frame|Model concept B: printed shell with partitions|Compare mass, strength and assembly time|Place major components in both|Estimate mass from CAD material data|Saturday demo: present trade; team picks one"],
["Descent concept + first test parachute dropped","Choose container parachute type and size|Choose payload descent method|Sew first test chute from ripstop|Drop from a building with known mass; film it|Compute real Cd from the drop timing|Saturday demo: descent concept with measured Cd"],
["Block diagram v1 + power budget v1","Confirm MCU choice with firmware team|Pick barometer, IMU, GPS and V/I sensor|Pick battery pack and regulators|Power budget: current × duty cycle × time|Check 2-hour runtime with 30% margin|Saturday demo: block diagram reviewed by E2, E3, C1"],
["Sensor module: barometer + IMU in one fixed-rate loop","Repo layout: drivers, app, config|Barometer driver with ground-zero calibration|IMU driver with SI units|Fixed-rate scheduler (sensors at 10 Hz)|EMA filter on altitude|Saturday demo: clean altitude and acceleration"],
["GPS + servo actuation module","GPS: latitude, longitude, altitude, satellites, UTC|Servo module with safe and armed states|Measure servo current and required torque|Test ToF and ultrasonic for the 2 m trigger|Camera test: record 720p to SD on command|Saturday demo: GPS fix + servo fires on command"],
["Telemetry packet format v1","List every telemetry field from the rules|Define ASCII CSV packet and command syntax|Define commands: CX, ST, SIM, SIMP, CAL, MEC, RESET|Ground range test at 200–500 m|GCS skeleton: read, parse, print|Saturday demo: packet spec document in repo"]]],
["Trade studies and ordering",1,"All parts chosen and ordered, with spares",[
["Orders placed + BOM v1","Collect final part choices from each lead|Check cost against the budget limit|Place orders: two of every critical part|Map each requirement to a design feature|Plan who writes which PDR section|Saturday demo: BOM and order tracker"],
["Detailed nose cone and container CAD v1","Nose cone profile per rule dimensions|Container wall, shoulder and clearance|Payload partitions and component mounts|Fastening plan: heat-set inserts and screws|Print a shoulder test ring|Saturday demo: test ring fit in tube; tolerances noted"],
["Printed release latch prototype v1","Design payload release latch|Design chute attachment: eyebolt, swivel|Design egg/instrument release concept|Print the latch|Cycle it 20 times under load|Saturday demo: latch with failure notes"],
["Schematic v1: power + MCU","Battery, switch, regulators, LEDs|MCU, crystal, boot pins, USB debug|Reverse-polarity protection and fuse|Battery voltage and current sensing|ERC check; review with E2|Saturday demo: schematic PDF"],
["SD logging of every sensor at 10 Hz","SD driver; new file per boot|CSV logging of all sensor channels|Test write speed and file integrity|Keep running if the SD card fails|Mission time from RTC or GPS|Saturday demo: 30-minute log with no gaps"],
["Camera recording started by the MCU","Wire camera module to the MCU|Start and stop recording by GPIO or UART|Check field of view for both camera positions|Measure camera current and heat|Check servo + camera on one rail for brownouts|Saturday demo: MCU-triggered video file"],
["Ground station v0: live text + two plots","Choose GCS stack (Python web or PyQt)|Live text table of every field|Live plots: altitude and voltage|Save every packet to CSV|Command box with echo display|Saturday demo: GCS running on bench radio"]]],
["Preliminary Design Review",1,"PDR document submitted",[
["PDR document compiled and submitted","Set PDR outline; confirm section owners|Write system overview, CONOPS, requirements|Collect drafts; first full review|Compliance table for every requirement|Add mass and cost budgets|Saturday: final review and submit"],
["PDR mechanical section","Mechanical overview and trade studies|CAD renders: launch and deployed|Mass budget per part|Material selection table|Survivability plan: 30 g shock, 15 g vibration|Saturday: section reviewed by coordinator"],
["PDR descent control section","Descent rate calculations with measured Cd|Chute sizing tables and drawings|Release mechanism trade study|Drop test graphs|Altitude vs time descent profile|Saturday: section reviewed"],
["PDR electrical power section","Final electrical block diagram|Power budget table|Battery choice and 2-hour proof|Switch and power indicator design|Connector and wiring plan|Saturday: section reviewed"],
["PDR flight software section","FSW state diagram|Sampling rates and data flow|Reset recovery design|Simulation mode design|Software development plan|Saturday: section reviewed"],
["PDR sensor subsystem section","Trade tables: barometer, IMU, GPS, V/I|Camera trade tables|Release-altitude sensor choice|Accuracy and data formats|Servo selection and torque calculation|Saturday: section reviewed"],
["PDR communication and GCS section","Radio configuration and packet tables|Command format table|Antenna trade: CanSat and ground|Link budget calculation|GCS design and screenshots|Saturday: section reviewed"]]],
["Prototype v1 build",2,"Breadboard avionics run the full sensor loop over the radio",[
["Interface control document","Connectors, pins and mounts per subsystem|Test matrix: test, week, pass criteria|Logbook and test report template|Chase late orders|Help route the wire harness|Saturday demo: ICD signed by every lead"],
["Full structure v1 printed","Print payload structure parts|Print container|Assemble with inserts; log fit issues|Slide in and out of the tube|Weigh every part vs budget|Saturday demo: v1 structure + issue list"],
["Container parachute v1 sewn and dropped","Cut and sew container chute|Spill hole, line lengths, swivel|Drop with ballast mass|Measure descent rate from video|Resize to hit target speed|Saturday demo: measured speed within ±3 m/s"],
["Battery-powered avionics on perfboard","Build power stage on perfboard|Load-test regulators with servos|Measure dips on an oscilloscope|Add bulk caps; separate servo rail|Start 2-hour battery runtime test|Saturday demo: power results"],
["State machine v1: launch pad to landed","Code all states and transitions|Launch detect: acceleration + altitude rise|Apogee detect with debounce|Release trigger at 80% of apogee|Landed detect: altitude stable|Saturday demo: run on recorded fake flight data"],
["Mechanisms tied to flight states","Release servo fires on state event|2 m instrument release logic|Cameras start at power-on, stop when landed|Manual MEC commands per mechanism|Servos never move at boot|Saturday demo: full sequence on the bench"],
["Sensor to radio to GCS, end to end","Add radio to the firmware loop|1 Hz telemetry with packet count|GCS: received count, lost count, state|GCS: GPS map with offline tiles|Command round trip with CMD_ECHO|Saturday demo: live bench telemetry"]]],
["Simulation mode and resets",2,"Simulation mode and reset recovery work end to end",[
["Subsystem test reports: sensors, power, radio","Sensor accuracy test with E2|Power endurance test with E1|Radio range test with C1|Write the three test reports|Update compliance table|Saturday demo: reports filed"],
["Structure v2 CAD with every v1 fix","Fix v1 issues in CAD|Tune walls and infill for mass|Switch and LED holes (10 mm max)|Battery holder with positive retention|Print v2 critical parts|Saturday demo: v2 fit check"],
["Payload descent system v1","Sew payload chute or glider v1|Write folding steps; time a deployment|Test spring ejection|Drop with payload mass|Measure descent rate and stability|Saturday demo: payload descent report"],
["PCB v1 sent for fabrication","Place parts to match the CAD|Route power, ground plane, decoupling|Locking connectors (JST-GH, XT30)|DRC and 3D check with M1|Send Gerbers and BOM to fab|Saturday demo: order confirmation"],
["Reset-safe firmware","Save state, packet count, ground altitude, time|Restore on boot; pull power mid-flight|Add watchdog timer|Handle brown-outs|20 random resets in a sim flight|Saturday demo: packet count never restarts"],
["Simulation mode in flight software","Gate on SIM ENABLE then ACTIVATE|SIMP pressure replaces the sensor|States driven by simulated altitude|F or S mode flag in telemetry|Run the sample flight profile CSV|Saturday demo: full simulated mission"],
["GCS simulation playback","Load pressure profile CSV|Send SIMP at 1 Hz|Sunlight theme: dark text, 14 pt+|All data on one screen, no tabs|Run GCS 2 hours on battery|Saturday demo: playback with E3"]]],
["First integrated drop",2,"Integrated CanSat v1 dropped with both descent stages",[
["Drop test plan + results v1","Plan site, safety and roles|Draft pre-test checklist|Integrate v1 with the team|Run the drop test|Collect video, logs and data|Saturday demo: failure review"],
["Integrated v1 assembled","Mount electronics in the structure|Harness and cable management|Mass check against the limit|Centre of gravity check|Support the drop test|Saturday demo: post-drop inspection"],
["Two-stage descent shown in a drop","Install both descent stages|Integrate release latch|Function test before drop|Drop test|Analyse descent video|Saturday demo: fix list"],
["Harness v1 + outside switch and LED verified","Build harness with strain relief|Power on from outside the container|Measure current in flight setup|Support drop test|Check every connector after impact|Saturday demo: harness report"],
["Flight logs analysed","Load flight firmware build|Watch states during the drop|Download SD log; plot altitude and acceleration|Compare detected events with video|Tune thresholds|Saturday demo: event timing table"],
["Mechanisms fired by firmware in a real drop","Arm mechanisms|Release triggered by altitude|Review camera footage|Tune release trigger|Fix issues found|Saturday demo: release timing report"],
["Telemetry received in the field","Field GCS and antenna setup|Telemetry during the drop|Packet loss analysis|Note antenna orientation effects|Fix GCS bugs|Saturday demo: field telemetry log"]]],
["Failure fixes",2,"Every v1 failure has a fix that has been retested",[
["FMEA v1 with owners for every risk","FMEA workshop per subsystem|Rank risks: severity × likelihood|Assign mitigations and owners|Track fixes daily|Update mass and cost budgets|Saturday demo: FMEA reviewed"],
["Structure v3 printed","Strengthen weak points from the drop|Improve assembly order|Print v3|Fit check|Weigh|Saturday demo: v3 vs v1 comparison"],
["Release latch v2: 100 cycles, zero jams","Redesign latch from failures|Add anti-jam features|100-cycle test|Release under full load|Improve chute packing|Saturday demo: cycle test log"],
["PCB v1 assembled and tested","Assemble PCB v1|Power up one rail at a time|Test every sensor on the PCB|Log bodges and errata|Start PCB v2 change list|Saturday demo: working board"],
["Firmware running on PCB v1","Port to the PCB pin map|Full sensor loop on the PCB|Check the loop never blocks|3-hour run test|Code review with E3|Saturday demo: 3-hour log"],
["Steering or descent control v1","Heading from IMU or magnetometer|Bearing to target from GPS|Control law to servo outputs|Bench test with fake GPS data|Limits and fallback to neutral|Saturday demo: servos respond to target bearing"],
["Antenna and link budget verified","Build or test the directional GCS antenna|Range test 1 km or more|Compare link budget to measurement|Test CanSat antenna inside the nose cone|Fix detuning|Saturday demo: range report"]]],
["Critical Design Review",2,"CDR document submitted",[
["CDR document submitted","Outline + changes-since-PDR table|System sections|Test results summary|Updated compliance table|Schedule, budget, procurement status|Saturday: final review and submit"],
["CDR mechanical section","Changes since PDR|Final renders and drawings|Measured mass budget|Structural test results|Assembly procedure|Saturday: section reviewed"],
["CDR descent section","Final chute specs|Measured descent rates|Mechanism test data|Folding procedure|Descent timeline|Saturday: section reviewed"],
["CDR power section","Final schematic|PCB layout images|Measured power budget|Battery runtime results|Changes since PDR|Saturday: section reviewed"],
["CDR flight software section","Final state diagram|Recovery and sim mode results|Data flow and timing|Test results|Changes since PDR|Saturday: section reviewed"],
["CDR sensors and mechanisms section","Final sensor specs and formats|Camera results with sample frames|Release trigger validation|Steering design and results|Changes since PDR|Saturday: section reviewed"],
["CDR communication and GCS section","Final radio configuration|Telemetry and command formats|Link budget and range results|GCS screenshots|Changes since PDR|Saturday: section reviewed"]]],
["Flight hardware build",3,"Flight-grade avionics v2 built, with a spare set",[
["Flight configuration list","Freeze versions of CAD, firmware, GCS|Spares plan: two avionics sets|Order final batch of parts|Track PCB v2|Outline mission operations manual|Saturday demo: configuration list"],
["Flight structure printed in final material","Final print settings|Print flight set + spare set|Inserts and threadlocker|Fit check|Record mass|Saturday demo: flight structure"],
["Flight parachutes sewn, plus spares","Final container chute + spare|Final payload descent + spare|Line pull-strength test|Packing check|Egg protection drop test|Saturday demo: flight chutes"],
["PCB v2: two boards built","Apply v2 layout fixes|Fabricate and assemble two boards|Functional test checklist|Secure heavy parts and joints|Spot-weld and insulate battery packs|Saturday demo: two tested boards"],
["Firmware release candidate 1","Feature freeze|Remove debug output; check timing|Tests for parser and states|Simulation regression run|Tag RC1 in Git|Saturday demo: RC1 sim mission"],
["Mechanisms and cameras on v2 avionics","Servos on v2|Camera trigger on v2|Tune steering loop on bench|Test every MEC command|Servo surge current test|Saturday demo: all actuators on v2"],
["GCS release candidate + portable kit","Freeze GCS features|Auto-reconnect when the radio drops|Portable kit: battery, shade, antenna mount|2-hour field battery test|Backup laptop with identical software|Saturday demo: portable GCS"]]],
["Full integration v2",3,"Flight-configuration CanSat integrated and fully functional",[
["Integrated functional test report","Plan integration day|Integrate flight unit|Test every command|Full simulated mission|Triage the fix list|Saturday demo: report signed"],
["Mass within limit and tolerance","Assemble flight unit|Check fit in tube|Final mass|Centre of gravity|Trim with ballast slot|Saturday demo: mass sheet"],
["Packing procedure card","Integrate descent and mechanisms|Pack|Function tests|Time the repack|Release under load|Saturday demo: one-page packing card"],
["Two-hour integrated runtime pass","Build flight harness|Power-on tests|2-hour runtime fully integrated|Record current profile|Check radio/camera interference|Saturday demo: runtime log"],
["Release candidate 2 passes sim and reset tests","Load RC1 on flight unit|Full sim mission|Reset mid-mission|Review logs|Fix bugs|Saturday demo: tag RC2"],
["Every mechanism fires by command and by state","Mechanism tests in flight unit|Check both camera views|Steering servo range|Failsafe test|Fix issues|Saturday demo: test log"],
["CSV file checked against the rules","Telemetry from flight unit|Full command list test|Compare GCS CSV with SD log|Packet loss count|Fix issues|Saturday demo: CSV sign-off"]]],
["Environmental testing",3,"Survives 30 g shock, 15 g vibration, heat and vacuum",[
["Environmental test report","Plan tests and safety|30 g drop/shock test|Vibration test|Thermal test (60 °C, 2 h)|Vacuum test for barometer and states|Saturday demo: report + failure review"],
["No structural damage after tests","Torque-check every screw|Support shock test; inspect cracks|Support vibration test; inspect|Inspect after thermal test|Fix weak points|Saturday demo: inspection photos"],
["Mechanisms hold state under all loads","Latch holds through shock|Latch holds through vibration|Chute stays packed|Release still works after tests|Fix issues|Saturday demo: mechanism test log"],
["No power interruption during tests","Watch power during shock|Check connectors after vibration|Battery behaviour in heat|Fix anything loose|Retest|Saturday demo: power log"],
["No false state changes from shock or noise","Check telemetry continuity|Look for false launch or apogee events|Vacuum chamber altitude test|Fix detection logic|Retest|Saturday demo: event log"],
["Mechanisms trigger correctly in vacuum test","Cameras survive tests|Servo positions hold|ToF works after tests|Release fires at vacuum-simulated altitude|Fix issues|Saturday demo: video of triggers"],
["Zero telemetry dropouts during tests","Record telemetry through every test|Check link after each test|Check antenna mount|Fix issues|Package test data|Saturday demo: telemetry log"]]],
["Flight testing",3,"Full mission dropped from a drone or high point",[
["Flight test report + permissions","Get permission and safety plan for the drop site|Rehearse the test checklist|Drop test 1|Analyse results|Drop test 2|Saturday demo: flight test report"],
["Structure survives repeated landings","Prepare flight unit|Support test 1|Inspect and repair|Support test 2|Inspect|Saturday demo: damage log"],
["Descent rates within tolerance","Pack both chutes|Test 1|Compare rates with target|Adjust|Test 2|Saturday demo: rate table"],
["Power stable through flight","Battery charge plan|Test 1|Review power logs|Fix|Test 2|Saturday demo: power report"],
["Events within ±1 s of video","Load flight build|Test 1|Compare events with video|Tune|Test 2|Saturday demo: event report"],
["Release and steering tuned","Test 1 release|Measure steering performance|Tune gains|Test 2|Measure landing distance to target|Saturday demo: tuning report"],
["95% or more packets received","Field GCS|Test 1|Range and loss analysis|Practise GPS-guided recovery|Test 2|Saturday demo: link report"]]],
["Fault injection",4,"Every top-15 risk has a fix proven by breaking it on purpose",[
["FMEA v2 closed","Review FMEA; plan fault tests|Radio-loss test with C1|GPS-loss test with E3|Sensor-failure test with E2|Power-dip test with E1|Saturday demo: FMEA sign-off"],
["Spare structure + field repair kit","Print spares|Repair kit: glue, inserts, screws, tape|Check quick-swap of damaged parts|Field repair drill|Recheck tolerances|Saturday demo: kit packed"],
["Backup deployment proven","Chute deploys even if latch fails (timer/backup)|Entanglement tests|Worst-case wind drop|Pack spare chute|Timed packing drill|Saturday demo: backup works"],
["Electrical fault tests passed","Short-circuit and fuse test|Low-battery behaviour|Reverse battery test|Connector pull test|4-hour burn-in of spare board|Saturday demo: fault log"],
["Firmware survives injected faults","Unplug a sensor mid-flight: keeps running|Remove SD card: keeps running|Barometer spike filtering|Watchdog reset tests|GPS no-fix behaviour|Saturday demo: tag RC3"],
["Fallback mode for every mechanism","Timer backup for release|ToF fails: barometer backs up 2 m trigger|Steering fails: lines go neutral|Camera fails: mission continues|Command override tests|Saturday demo: fallback table"],
["Communication fault tests passed","Radio loss and reconnect|GCS crash: restart keeps CSV|Malformed commands rejected|Interference test|Backup GCS swap drill|Saturday demo: fault log"]]],
["Mission rehearsals",4,"Two full timed dress rehearsals passed",[
["Mission operations manual","Checklists: pre-launch, integration, launch, recovery|Assign roles: mission control, GCS crew, recovery, CanSat crew|Rehearsal 1 timed|Fix procedures|Rehearsal 2|Saturday demo: printed manual"],
["Assembly checklist and target time","Write assembly checklist|Rehearsal 1|Time assembly|Remove slow steps|Rehearsal 2|Saturday demo: tool kit list"],
["Packing and recovery checklists","Write packing checklist|Rehearsal 1|Write recovery steps|Fix procedure|Rehearsal 2|Saturday demo: checklists"],
["Power-on and charging checklist","Write power checklist|Battery charge and storage log|Rehearsal 1|Fix|Rehearsal 2|Saturday demo: checklist"],
["Software checklist: CAL, ST, CX ON","Write FSW launch checklist|Rehearsal 1|Check calibration and time set|Fix|Rehearsal 2|Saturday demo: checklist"],
["Mechanism arming checklist","Write arming checklist|Rehearsal 1|Check camera start|Fix|Rehearsal 2|Saturday demo: checklist"],
["GCS setup checklist","Write GCS setup checklist|Rehearsal 1|Antenna tracking practice|Fix|Rehearsal 2|Saturday demo: checklist"]]],
["Flight readiness",4,"Flight readiness passed: CanSat, spares and team packed to launch",[
["Flight readiness review + launch kit","Self-review against every requirement|Final compliance sign-off|Packing list and transport cases|Final expense report|Launch campaign briefing|Saturday: ship"],
["Flight and spare structures packed","Final flight build|Spare build|Pack in foam cases|Tool kit check|Final mass record|Saturday: ship"],
["Chutes packed with spares","Final chute inspection|Pack spares|Packing kit|Final drop check|Label everything|Saturday: ship"],
["Batteries and boards ready to fly","Charge and log batteries|Spare board test|Pack electronics safely|Multimeter and soldering kit|Final checks|Saturday: ship"],
["Firmware flight build tagged and flashed","Flash final build on both boards|Verify checksums|Backup firmware on two laptops|Final sim run|Freeze repo|Saturday: ship"],
["Mechanisms and cameras ready","SD cards formatted|Camera test recordings|Servo check|Spare servos packed|Final arm test|Saturday: ship"],
["GCS and antenna packed","GCS final test|Backup laptop test|Antenna and cables packed|Power banks charged|Final link test|Saturday: ship"]]]
];

// Date helpers shared by seed + app (local dates, YYYY-MM-DD)
export function addDays(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

// Expand the plan into flat task rows (no ids)
export function expandTasks(start = START_DATE) {
  const rows = [];
  WEEKS.forEach(([wTitle, , goal, per], w) => {
    per.forEach(([deliv, days], i) => {
      const s = PLAN_SLOTS[i];
      String(days).split("|").forEach((t, d) => {
        rows.push({ slot: s.slot, title: t, description: "", subsystem: s.subsystem, priority: d === 5 ? "high" : "medium",
          kind: "daily", week_no: w + 1, due_date: addDays(start, w * 7 + d) });
      });
      rows.push({ slot: s.slot, title: deliv, description: `Week ${w + 1} deliverable — ${wTitle}. Team goal: ${goal}`,
        subsystem: s.subsystem, priority: "high", kind: "weekly", week_no: w + 1, due_date: addDays(start, w * 7 + 5) });
    });
  });
  return rows;
}
