/* MongoDB Playground — open in VS Code with the MongoDB extension, pick the
 * dubstudio connection in the top-right, then click ▶ on any block.
 *
 * Connect first: MongoDB icon in the sidebar → Add Connection →
 *   mongodb://localhost:27017
 *
 * Blocks are independent. Select one and press Ctrl+Shift+Alt+P to run only
 * that selection instead of the whole file.
 */

use("dubstudio");

// ---- the job queue, newest first -------------------------------------
// progress is a fraction of the five stages, so 0.6 means three are done.
db.episodes
  .find(
    {},
    { title: 1, status: 1, stage: 1, progress: 1, language: 1,
      attempts: 1, errorMessage: 1, createdAt: 1 },
  )
  .sort({ createdAt: -1 })
  .limit(20);

// ---- which stages checkpointed, and how long each took ---------------
// This is what makes a retry resume instead of restarting.
db.episodes.aggregate([
  { $sort: { createdAt: -1 } },
  { $limit: 5 },
  { $project: {
      title: 1, status: 1,
      stages: { $objectToArray: { $ifNull: ["$stages", {}] } },
  } },
  { $unwind: { path: "$stages", preserveNullAndEmptyArrays: true } },
  { $project: {
      title: 1, status: 1,
      stage: "$stages.k",
      outcome: "$stages.v.status",
      seconds: "$stages.v.seconds",
  } },
]);

// ---- jobs a worker currently holds -----------------------------------
// A lease in the future means someone is working on it. A lease in the past
// on a running job means the worker died and the reaper has not swept yet.
db.episodes.find(
  { status: "running" },
  { title: 1, stage: 1, workerId: 1, leaseUntil: 1, attempts: 1 },
);

// ---- anything that failed, and where ---------------------------------
db.episodes.find(
  { status: "failed" },
  { title: 1, stage: 1, errorMessage: 1, attempts: 1 },
);

// ---- catalog seeded by scripts/seed.js -------------------------------
db.languages.find({}, { code: 1, name: 1, active: 1, isDefault: 1 }).sort({ code: 1 });
db.plans.find({}, { key: 1, name: 1, priceMonthly: 1, episodesPerMonth: 1 });

// ---- users and their quota -------------------------------------------
db.subscriptions.aggregate([
  { $lookup: { from: "users", localField: "userId", foreignField: "_id", as: "u" } },
  { $unwind: "$u" },
  { $lookup: { from: "plans", localField: "planId", foreignField: "_id", as: "p" } },
  { $unwind: "$p" },
  { $project: {
      _id: 0,
      email: "$u.email",
      plan: "$p.key",
      status: 1,
      used: "$creditsUsedThisCycle",
      limit: "$creditsLimitThisCycle",
  } },
]);

// ---- the indexes the queue rides on ----------------------------------
// Without queue_claim, every worker poll is a collection scan.
db.episodes.getIndexes();

// ---- reset between test runs (destructive) ---------------------------
// Clears jobs and their credit usage but keeps accounts and the catalog.
// db.episodes.deleteMany({});
// db.subscriptions.updateMany({}, { $set: { creditsUsedThisCycle: 0 } });
