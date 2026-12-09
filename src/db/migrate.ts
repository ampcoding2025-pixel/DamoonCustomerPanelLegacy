import mongoose from "mongoose";
import type { Db } from "mongodb";

const RENAMES: Array<[string, string]> = [
  ["didar_users", "users"],
  ["didar_companies", "companies"],
];

async function collectionNames(db: Db): Promise<Set<string>> {
  return new Set((await db.listCollections().toArray()).map((item) => item.name));
}

function mongoErrorCode(error: unknown): number | undefined {
  if (error && typeof error === "object" && "code" in error) {
    return Number((error as { code?: unknown }).code);
  }

  return undefined;
}

async function moveCollection(db: Db, from: string, to: string): Promise<void> {
  const names = await collectionNames(db);
  if (!names.has(from)) {
    return;
  }

  if (!names.has(to)) {
    try {
      await db.collection(from).rename(to);
      return;
    } catch (err) {
      if (mongoErrorCode(err) !== 48) {
        throw err;
      }
    }
  }

  const targetCount = await db.collection(to).countDocuments();
  if (targetCount === 0) {
    try {
      await db.collection(to).drop();
    } catch {
      // Collection may not exist after a race with indexes.
    }

    try {
      await db.collection(from).rename(to);
      return;
    } catch (err) {
      if (mongoErrorCode(err) !== 48) {
        throw err;
      }
    }

    const docs = await db.collection(from).find().toArray();
    if (docs.length) {
      await db.collection(to).insertMany(docs);
    }
  }

  await db.collection(from).drop().catch(() => undefined);
}

export async function MigrateDidarCollections(): Promise<void> {
  const db = mongoose.connection.db;

  if (!db) {
    return;
  }

  for (const [from, to] of RENAMES) {
    await moveCollection(db, from, to);
  }

  await db.collection("customers").updateMany(
    { $or: [{ username: "" }, { username: null }] },
    { $unset: { username: 1 } }
  );

  await db.collection("members").updateMany({}, { $unset: { points: 1, level: 1 } });

  const customers = db.collection("customers");
  const cursor = customers.find({
    Email: { $exists: true, $nin: ["", null] },
  });

  for await (const doc of cursor) {
    const email = String(doc.Email || "").trim().toLowerCase();
    const current = String(doc.username || "").trim().toLowerCase();
    if (!email.includes("@") || current === email) {
      continue;
    }

    const taken = await customers.findOne({
      username: email,
      _id: { $ne: doc._id },
    });
    if (taken) {
      continue;
    }

    await customers.updateOne({ _id: doc._id }, { $set: { username: email } });
  }

  try {
    await db.collection("members").updateMany(
      { email: { $exists: true, $nin: ["", null] } },
      [{ $set: { username: { $toLower: "$email" } } }]
    );
  } catch (err) {
    // Aggregation-pipeline updates are unsupported on some Mongo-compatible backends (e.g. FerretDB SQLite).
    console.warn("MigrateDidarCollections: skipped members username pipeline update:", (err as Error).message);
  }
}
