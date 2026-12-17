import { eq, lt } from "drizzle-orm";
import { db } from "../db/client.js";
import { conversationState } from "../db/schema.js";

// Адаптер сховища для @grammyjs/conversations: стан діалогів переживає перезапуск
export const conversationStorage = {
  async read(key) {
    const [row] = await db
      .select({ value: conversationState.value })
      .from(conversationState)
      .where(eq(conversationState.key, key))
      .limit(1);
    return row ? JSON.parse(row.value) : undefined;
  },

  async write(key, value) {
    // Якщо тут впаде bigint, треба повернути його рядком із conversation.external
    const json = JSON.stringify(value);
    await db
      .insert(conversationState)
      .values({ key, value: json })
      .onConflictDoUpdate({
        target: conversationState.key,
        set: { value: json, updatedAt: new Date() },
      });
  },

  async delete(key) {
    await db.delete(conversationState).where(eq(conversationState.key, key));
  },
};

// Покинуті діалоги (користувач пішов, не завершивши) не мають жити вічно
export async function cleanupStaleConversations(days = 7) {
  const cutoff = new Date(Date.now() - days * 86_400_000);
  const rows = await db
    .delete(conversationState)
    .where(lt(conversationState.updatedAt, cutoff))
    .returning({ key: conversationState.key });
  console.log(`[conversations] Очищено застарілих діалогів: ${rows.length}`);
}