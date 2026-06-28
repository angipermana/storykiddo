const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();
// Node < 22 doesn't have native WebSocket, required for Supabase Realtime
global.WebSocket = require('ws');

const supabaseUrl = process.env.SUPABASE_URL || 'https://dummy.supabase.co';
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || 'dummy';
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'dummy';

// supabasePublic — pakai ANON_KEY (untuk operasi user biasa)
const supabasePublic = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { persistSession: false }
});

// supabaseAdmin — pakai SERVICE_ROLE_KEY (untuk operasi admin, bypass RLS)
const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: { persistSession: false }
});

module.exports = {
  supabasePublic,
  supabaseAdmin
};
