/** Problems make every page fail. Warnings are for settings that may be intended. */
export function checkSettings(env: Record<string, string | undefined>) {
  const problems = ["SUPABASE_URL", "SUPABASE_SECRET_KEY", "SUPABASE_PUBLISHABLE_KEY"].filter((name) => !env[name]).map((name) => `${name} is empty.`);
  const warnings: string[] = [];
  if (env.SUPABASE_PUBLISHABLE_KEY && (env.SUPABASE_PUBLISHABLE_KEY === env.SUPABASE_SECRET_KEY || /^sb_secret_/.test(env.SUPABASE_PUBLISHABLE_KEY))) {
    problems.push("SUPABASE_PUBLISHABLE_KEY holds a secret key, which would skip all access rules.");
  }
  for (const name of ["DEMO_START_LIMIT", "ENQUIRY_LIMIT", "ENQUIRIES_PER_DAY", "VISIT_CHANGES_LIMIT"]) {
    if (env[name] && !(Number(env[name]) >= 0)) problems.push(`${name} must be a number, 0 or more.`);
  }
  if (env.RECEPTIONIST_KEY && env.RECEPTIONIST_KEY.length < 24) problems.push("RECEPTIONIST_KEY is too short. Use at least 24 random characters.");
  if (env.CRON_KEY && env.CRON_KEY.length < 24) problems.push("CRON_KEY is too short. Use at least 24 random characters.");
  if (env.MESSAGE_TIMER === "off" && !env.CRON_KEY) problems.push("MESSAGE_TIMER is off and CRON_KEY is empty, so follow-ups would never be sent.");
  if (env.NODE_ENV === "production" && !env.CLIENT_IP_HEADER) warnings.push("CLIENT_IP_HEADER is empty, so x-forwarded-for is used. Check that your host sets it, or every visitor shares the same limits.");
  return { problems, warnings };
}
