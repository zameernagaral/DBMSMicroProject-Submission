import pool from "./db.js";

export async function transaction(work) {
  const client = await pool.getConnection();
  try {
    await client.beginTransaction();
    const result = await work(client);
    await client.commit();
    return result;
  } catch (error) {
    await client.rollback();
    throw error;
  } finally {
    client.release();
  }
}

export function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}
