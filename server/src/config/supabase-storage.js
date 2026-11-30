const { createClient } = require('@supabase/supabase-js');

const requiredVariables = [
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_VEHICLE_BUCKET',
  'SUPABASE_PAYMENT_BUCKET',
];

const missingVariables = requiredVariables.filter((name) => !process.env[name]);

if (missingVariables.length > 0) {
  throw new Error(
    `Supabase Storage configuration is incomplete. Set: ${missingVariables.join(', ')}`
  );
}

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  }
);

module.exports = {
  supabase,
  vehicleBucket: process.env.SUPABASE_VEHICLE_BUCKET,
  paymentBucket: process.env.SUPABASE_PAYMENT_BUCKET,
};
