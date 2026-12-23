import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

export type Db = SupabaseClient<Database>;
export const client = (key: "SUPABASE_SECRET_KEY" | "SUPABASE_PUBLISHABLE_KEY"): Db => createClient<Database>(process.env.SUPABASE_URL!, process.env[key]!, { auth: { persistSession: false } });
export const admin = client("SUPABASE_SECRET_KEY");

const users: string[] = [];
/** An owner with a business. "empty" has no leads. */
export async function owner(kind: "empty" | "demo") {
  const db = client("SUPABASE_PUBLISHABLE_KEY");
  const { data, error } = await db.auth.signInAnonymously();
  if (error) throw error;
  users.push(data.user!.id);
  if (kind === "demo") await db.rpc("start_demo").throwOnError();
  else await admin.from("business").insert({ owner_id: data.user!.id, name: "Test Roofing", phone: "+16145550142", time_zone: "America/New_York", services: ["Leak repair", "Roof inspection"] }).throwOnError();
  const { data: business } = await db.from("business").select().single().throwOnError();
  return { db, business, userId: data.user!.id };
}
export const cleanUp = () => Promise.all(users.splice(0).map((id) => admin.auth.admin.deleteUser(id)));

type Enquiry = Partial<Database["public"]["Functions"]["receive_enquiry"]["Args"]>;
export const send = async (form: string, enquiry: Enquiry = {}) =>
  (await admin.rpc("receive_enquiry", { p_form: form, p_submission: randomUUID(), p_source: "website_form", p_name: "Ada Quill", p_phone: "+16145550181", p_service: "Leak repair", p_urgency: "soon", ...enquiry }).single().throwOnError()).data;

export async function everything(businessId: string) {
  const [customers, leads, messages, activity] = await Promise.all([
    admin.from("customer").select().eq("business_id", businessId).order("created_at").throwOnError(),
    admin.from("lead").select().eq("business_id", businessId).order("created_at").throwOnError(),
    admin.from("message").select().eq("business_id", businessId).order("sent_at").throwOnError(),
    admin.from("activity").select().eq("business_id", businessId).order("id").throwOnError(),
  ]);
  return { customers: customers.data, leads: leads.data, messages: messages.data, activity: activity.data };
}
