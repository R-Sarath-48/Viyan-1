// ─── VIYAN-1 portal configuration ───────────────────────────────────────────
// 1. Create a free Supabase project, then paste its URL and anon (public) key here.
//    The anon key is safe to publish: every table is protected by row-level security.
// 2. Leave both empty to run the site in DEMO MODE (sample data kept in your browser only).

export const SUPABASE_URL = "https://rcvkjnryquushdonswmj.supabase.co";       // e.g. "https://abcdxyz.supabase.co"
export const SUPABASE_ANON_KEY = "sb_publishable_GrmGIm4eF56rD8v3EbNvRA_kd9AAegh";  // Project settings → API → anon public key

// ─── Public homepage text (edit freely) ─────────────────────────────────────
export const SITE = {
  team: "VIYAN-1",
  sat: "VIYAN SAT-1",
  competition: "IN-SPACe CAN-7USAT 2027",
  motto: "Built to fail safe. Built to fly.",
  // Team identity section, shown right under the hero
  identity: {
    team: "Team Viyan",
    cansat: "ViyanSat-1",
    tagline: "Exploring the Vastness of the Sky Through Precision Telemetry.",
    word: "வியன்",
    wordMeaning: ["the sky", "boundless vastness", "scientific wonder"],
    bio: [
      "Team Viyan takes its name from the classical Tamil word Viyan (வியன்), signifying the sky, boundless vastness, and scientific wonder.",
      "Combining atmospheric engineering with precision telemetry, our mission explores, measures, and navigates the Planetary Boundary Layer — bridging classical Tamil environmental observation with modern aerospace innovation.",
    ],
    motto: "வியன் நோக்கி",
    mottoLatin: "Viyan Nokki",
    mottoMeaning: "Toward the Vast Sky",
    gcs: "Viyan-GCS",
    packetPrefix: "VIYAN01",
    subsystems: [
      ["Avionics", "Flight computer, state machine, and onboard storage"],
      ["Atmos", "Atmospheric sensors and boundary-layer payload"],
      ["Comm", "RF telemetry downlink/uplink and ground dashboard"],
      ["Mech", "Chassis structure, deployment, and parachute recovery"],
    ],
  },
  // Draft story — replace with your team's own words.
  story: [
    "VIYAN-1 began with seven students and one question: what would it take to build a CanSat that keeps working when things go wrong?",
    "We are first-time CanSat builders, so we planned for failure from day one. Every subsystem has an owner, every risk has a test, and every week ends with something shown working — not just described.",
    "The name VIYAN is our reminder that the sky is where the work is judged. Follow our progress here as we design, break, fix and fly.",
  ],
  mission:
    "Design, validate, and fly VIYAN-1 — a fault-resilient CanSat built to execute every flight phase, survive recovery impacts, and complete full telemetry and payload objectives at IN-SPACe CAN-7USAT 2027.",
  pillars: [
    ["Every flight phase", "Launch, apogee, container descent, payload release and landing — each detected and executed by the flight software."],
    ["Fault-resilient", "Resets, sensor loss, radio dropouts and latch jams are tested on purpose, with a fallback for each."],
    ["Survive recovery", "Structure, batteries and connectors designed and shock-tested for landing impacts."],
    ["Full telemetry + payload", "1 Hz telemetry to our ground station, onboard logging and every payload objective completed."],
  ],
  contactEmail: "", // optional public contact address shown in the footer
};
