import bcrypt from "bcryptjs";
import { ObjectId } from "mongodb";
import { getUsersCollection } from "./db.js";

const SALT_ROUNDS = 10;

export async function createUser(email, password) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await getUsersCollection().findOne({ email: normalizedEmail });

  if (existing) {
    const err = new Error("Email already registered");
    err.code = "EMAIL_EXISTS";
    throw err;
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const doc = {
    email: normalizedEmail,
    passwordHash,
    createdAt: new Date(),
  };

  const result = await getUsersCollection().insertOne(doc);
  return {
    id: result.insertedId.toString(),
    email: normalizedEmail,
  };
}

export async function findUserByEmail(email) {
  return getUsersCollection().findOne({ email: email.trim().toLowerCase() });
}

export async function findUserById(id) {
  if (!ObjectId.isValid(id)) return null;
  return getUsersCollection().findOne({ _id: new ObjectId(id) });
}

export async function verifyUser(email, password) {
  const user = await findUserByEmail(email);
  if (!user) return null;

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) return null;

  return {
    id: user._id.toString(),
    email: user.email,
  };
}
