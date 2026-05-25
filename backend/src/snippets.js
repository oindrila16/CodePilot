import { getSnippetsCollection } from "./db.js";

function formatSnippet(doc) {
  return {
    id: doc._id.toString(),
    code: doc.code,
    createdAt: doc.createdAt,
  };
}

export async function saveSnippet(userId, code) {
  const doc = {
    userId,
    code,
    createdAt: new Date(),
  };

  const result = await getSnippetsCollection().insertOne(doc);
  return formatSnippet({ _id: result.insertedId, ...doc });
}

export async function getSnippetsByUser(userId) {
  const docs = await getSnippetsCollection()
    .find({ userId })
    .sort({ createdAt: -1 })
    .toArray();

  return docs.map(formatSnippet);
}
