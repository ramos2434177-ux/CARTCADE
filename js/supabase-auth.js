// Supabase authentication bridge for Cartcade.
// Product, cart, order, and reward features are migrated separately in later stages.
(function () {
    "use strict";

    var client = window.cartcadeSupabase;
    var PROFILE_KEY = "cartcade_supabase_profile";
    var SESSION_KEY = "cartcade_session";

    if (!client) {
        window.CartCadeSupabaseAuth = {
            ready: Promise.resolve(null),
            signIn: async function () { return { error: new Error("Supabase could not be initialized. Check the connection and reload.") }; },
            signUp: async function () { return { error: new Error("Supabase could not be initialized. Check the connection and reload.") }; },
            signOut: async function () { return { error: null }; },
            getProfile: function () { return null; }
        };
        return;
    }

    function clearCachedProfile() {
        localStorage.removeItem(PROFILE_KEY);
        localStorage.removeItem(SESSION_KEY);
    }

    function readCachedProfile() {
        try {
            var saved = localStorage.getItem(PROFILE_KEY);
            return saved ? JSON.parse(saved) : null;
        }
        catch (error) {
            console.error("Unable to read the Cartcade profile cache:", error);
            clearCachedProfile();
            return null;
        }
    }

    function saveCachedProfile(profile) {
        if (!profile || !profile.id) {
            clearCachedProfile();
            return null;
        }
        localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
        localStorage.setItem(SESSION_KEY, String(profile.id));
        return profile;
    }

    async function loadProfile(userId, authUser) {
        var result = await client
            .from("profiles")
            .select("id, username, email, role, coins, created_at")
            .eq("id", userId)
            .single();

        if (result.error) {
            throw result.error;
        }

        var row = result.data;
        var previousProfile = readCachedProfile();
        var localCoins = previousProfile && String(previousProfile.id) === String(row.id)
            ? Math.max(0, Number(previousProfile.coins) || 0)
            : Math.max(0, Number(row.coins) || 0);

        return saveCachedProfile({
            id: row.id,
            username: row.username || (authUser && authUser.email ? authUser.email.split("@")[0] : "Cartcade Customer"),
            email: row.email || (authUser ? authUser.email : ""),
            role: row.role || "customer",
            // Keep the existing local reward balance until Shop Coins are migrated to the database.
            coins: localCoins,
            joinedAt: row.created_at || (authUser && authUser.created_at) || new Date().toISOString()
        });
    }

    async function restoreSession() {
        var result = await client.auth.getSession();
        if (result.error) {
            clearCachedProfile();
            throw result.error;
        }

        if (!result.data.session) {
            clearCachedProfile();
            return null;
        }

        try {
            return await loadProfile(result.data.session.user.id, result.data.session.user);
        }
        catch (error) {
            console.error("Unable to load the Cartcade profile:", error);
            clearCachedProfile();
            return null;
        }
    }

    var ready = restoreSession();

    client.auth.onAuthStateChange(function (event, session) {
        if (event === "SIGNED_OUT" || !session) {
            clearCachedProfile();
            return;
        }

        if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "USER_UPDATED") {
            window.setTimeout(function () {
                loadProfile(session.user.id, session.user).catch(function (error) {
                    console.error("Unable to refresh the Cartcade profile:", error);
                });
            }, 0);
        }
    });

    window.CartCadeSupabaseAuth = {
        client: client,
        ready: ready,
        getProfile: readCachedProfile,

        signIn: async function (email, password) {
            var result = await client.auth.signInWithPassword({
                email: String(email || "").trim().toLowerCase(),
                password: password
            });
            if (result.error) {
                return { error: result.error };
            }
            try {
                var profile = await loadProfile(result.data.user.id, result.data.user);
                return { error: null, profile: profile };
            }
            catch (error) {
                await client.auth.signOut();
                clearCachedProfile();
                return { error: new Error("Your account was signed in, but its Cartcade profile could not be loaded. Contact the project administrator.") };
            }
        },

        signUp: async function (username, email, password) {
            var redirectUrl = new URL("login.html", window.location.href).toString();
            var result = await client.auth.signUp({
                email: String(email || "").trim().toLowerCase(),
                password: password,
                options: {
                    data: { username: String(username || "").trim() },
                    emailRedirectTo: redirectUrl
                }
            });

            if (result.error) {
                return { error: result.error, requiresEmailConfirmation: false };
            }

            if (result.data.session && result.data.user) {
                try {
                    var profile = await loadProfile(result.data.user.id, result.data.user);
                    return { error: null, profile: profile, requiresEmailConfirmation: false };
                }
                catch (error) {
                    return { error: new Error("Your account was created, but the Cartcade profile could not be loaded. Please contact the project administrator."), requiresEmailConfirmation: false };
                }
            }

            return { error: null, requiresEmailConfirmation: true };
        },

        signOut: async function () {
            var result = await client.auth.signOut();
            clearCachedProfile();
            return result;
        },

        refreshProfile: async function () {
            var sessionResult = await client.auth.getSession();
            if (sessionResult.error || !sessionResult.data.session) {
                clearCachedProfile();
                return null;
            }
            return loadProfile(sessionResult.data.session.user.id, sessionResult.data.session.user);
        },

        updateUsername: async function (username) {
            var result = await client.rpc("update_my_username", {
                new_username: String(username || "").trim()
            });
            if (result.error) {
                return { error: result.error };
            }
            try {
                var profile = await this.refreshProfile();
                return { error: null, profile: profile };
            }
            catch (error) {
                return { error: error };
            }
        }
    };
})();
