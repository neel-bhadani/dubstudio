// Seed the catalog the API validates uploads against: languages, stock voices,
// and billing plans. The Node implementation had four seed scripts; this is
// their replacement and it is idempotent, so re-running only fills gaps.
//
//   docker compose exec -T mongo mongosh dubstudio --quiet < scripts/seed.js
//
// Language codes and voice ids are kept in step with
// pipeline-service/pipeline/voices.py — a language the worker cannot speak
// must not be offered at upload.

const now = new Date();

// [code, English name, piper checkpoint]. The piper id is what the worker's
// synthesize stage resolves; see voices.py.
const CATALOG = [
  ["EN", "English",            "en_US-lessac-medium"],
  ["ES", "Spanish",            "es_ES-davefx-medium"],
  ["FR", "French",             "fr_FR-siwis-medium"],
  ["DE", "German",             "de_DE-thorsten-medium"],
  ["IT", "Italian",            "it_IT-paola-medium"],
  ["PT", "Portuguese",         "pt_BR-faber-medium"],
  ["JA", "Japanese",           "ja_JA-hi_fi_captain-medium"],
  ["KO", "Korean",             "ko_KR-kss-medium"],
  ["ZH", "Mandarin Chinese",   "zh_CN-huayan-medium"],
  ["HI", "Hindi",              "hi_IN-pratham-medium"],
  ["AR", "Arabic",             "ar_JO-kareem-medium"],
  ["NL", "Dutch",              "nl_NL-pim-medium"],
  ["TR", "Turkish",            "tr_TR-dfki-medium"],
];

let langs = 0;
for (const [code, name] of CATALOG) {
  const res = db.languages.updateOne(
    { code },
    {
      $set: { name, active: true, isDefault: code === "EN", updatedAt: now },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );
  if (res.upsertedCount) langs++;
}

// Stock voices carry userId: null — that is what distinguishes them from a
// user's cloned voice, which is visible only to its owner.
let voices = 0;
for (const [code, name, piperId] of CATALOG) {
  const res = db.voices.updateOne(
    { provider: "piper", providerVoiceId: piperId },
    {
      $set: {
        name: `${name} (Piper)`,
        meta: `Preset ${name} voice`,
        cloned: false,
        userId: null,
        samplePath: null,
        isActive: true,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );
  if (res.upsertedCount) voices++;
}

// episodesPerMonth: -1 is the "unlimited" sentinel the Go model reads as
// models.Unlimited. Prices are placeholders — no payment provider is wired up,
// so change-plan records the switch locally.
const PLANS = [
  { key: "starter", name: "Starter", priceMonthly: 0,  episodesPerMonth: 5,
    showProfilesLimit: 1,  priorityProcessing: false, teamSeats: false, apiAccess: false,
    features: ["5 episodes / month", "12 target languages", "Standard queue"] },
  { key: "pro",     name: "Pro",     priceMonthly: 29, episodesPerMonth: 50,
    showProfilesLimit: 10, priorityProcessing: true,  teamSeats: false, apiAccess: false,
    features: ["50 episodes / month", "Priority queue", "10 show profiles"] },
  { key: "studio",  name: "Studio",  priceMonthly: 99, episodesPerMonth: -1,
    showProfilesLimit: -1, priorityProcessing: true,  teamSeats: true,  apiAccess: true,
    features: ["Unlimited episodes", "Team seats", "API access"] },
];

let plans = 0;
for (const p of PLANS) {
  const res = db.plans.updateOne(
    { key: p.key },
    {
      $set: { ...p, stripePriceId: null, isActive: true, updatedAt: now },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );
  if (res.upsertedCount) plans++;
}

print(`languages: ${db.languages.countDocuments()} total (${langs} new)`);
print(`voices:    ${db.voices.countDocuments()} total (${voices} new)`);
print(`plans:     ${db.plans.countDocuments()} total (${plans} new)`);
