// Supabase browser configuration for Cartcade.
// The publishable key is designed for browser use. Never place a secret/service_role key here.
(function () {
    "use strict";

    var SUPABASE_URL = "https://yplhssbizsqvqvaibbjf.supabase.co";
    var SUPABASE_PUBLISHABLE_KEY = "sb_publishable_qkFM_RleyOQQgQ3CGWcxOA_Hm5mFU5D";

    if (!window.supabase || typeof window.supabase.createClient !== "function") {
        console.error("Supabase JS could not be loaded. Check your internet connection.");
        return;
    }

    window.cartcadeSupabase = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY,
        {
            auth: {
                autoRefreshToken: true,
                persistSession: true,
                detectSessionInUrl: true
            }
        }
    );
    window.CARTCADE_SUPABASE_ENABLED = true;
})();
