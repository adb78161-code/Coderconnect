// Backend configuration only. Paste your values from Supabase > Project Settings > API.
// The anon key is safe in the browser because Row Level Security (schema.sql) protects the data.
// Never put the service_role key here.
window.CC_CONFIG = {
  SUPABASE_URL: "https://wunxkwfpypebfbylvauv.supabase.co/rest/v1/",
  SUPABASE_ANON_KEY: "sb_publishable_JUA17ICsVDGmnmuNU-dxBw_lmLO0RaO",
  CALL_PROVIDER_BASE: "https://meet.jit.si/" // swap for Daily, LiveKit, Twilio etc.
};
