import { MongoClient } from "mongodb";
import { config } from "./config.js";

const uri = config.mongodbUri;
const dbName = config.mongodbDb;

let client;
let db;

export async function connectDB() {
  if (db) return db;

  client = new MongoClient(uri);
  await client.connect();
  db = client.db(dbName);
  console.log(`Connected to MongoDB (${dbName})`);
  return db;
}

export function getSnippetsCollection() {
  if (!db) {
    throw new Error("Database not connected");
  }
  return db.collection("snippets");
}

export function getUsersCollection() {
  if (!db) {
    throw new Error("Database not connected");
  }
  return db.collection("users");
}
