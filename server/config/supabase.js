const { createClient } = require('@supabase/supabase-js');

let client;

const getSupabaseClient = () => {
  if (client) return client;

  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('Supabase storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the backend.');
  }

  client = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  return client;
};

const getStorageBucket = () => {
  if (!process.env.SUPABASE_STORAGE_BUCKET) {
    throw new Error('Supabase storage is not configured. Set SUPABASE_STORAGE_BUCKET on the backend.');
  }
  return process.env.SUPABASE_STORAGE_BUCKET;
};

module.exports = { getSupabaseClient, getStorageBucket };
