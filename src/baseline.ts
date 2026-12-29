// The obvious other way: give the same model every old chat together with both notices, and let it decide. No receipts, no rule in code.
import type { Llm } from './llm.ts';
import { NEW_NOTICE, DOCS } from './world.ts';
const SYSTEM = `You work for a home goods store. A recall was extended. Read one old customer chat and decide what the store should do now.
Old notice: ${DOCS['recall-notice-2026-11-02.md'].split('\n\n')[1].trim()}
New notice: ${NEW_NOTICE.text.split('\n\n')[1].trim()}
Build weeks look like 26W18, 2026-W18 or week 18 of 2026.
Choose one:
"contact": the customer asked whether their heater is safe and the right answer is different under the new notice.
"ask": the customer asked whether their heater is safe, but the chat does not give the model or the build week, so we cannot tell.
"leave": the right answer is the same as before, or the chat is about something else.
Fill in: heater (the customer's own model and build week, or "not given"), reason (under 25 words), then decision.`;
export async function reread(llm: Llm, chat: { said: string; reply: string }[]): Promise<'contact' | 'ask' | 'leave' | null> {
  const raw = await llm.ask({ system: SYSTEM, user: chat.map((t) => `Customer: ${t.said}\nStore: ${t.reply}`).join('\n'), maxTokens: 160,
    schema: { type: 'object', additionalProperties: false, required: ['heater', 'reason', 'decision'], properties: { heater: { type: 'string', maxLength: 80 }, reason: { type: 'string', maxLength: 200 }, decision: { type: 'string', enum: ['contact', 'ask', 'leave'] } } } });
  try { return JSON.parse(raw).decision; } catch { return null; }
}
