// CARTCADE - signed-in shopping cart synchronization with Supabase.
// Guest carts remain in localStorage. Signed-in carts are stored per account.
(function () {
    "use strict";

    var client = window.cartcadeSupabase;
    var auth = window.CartCadeSupabaseAuth;
    var GUEST_KEY = "cartcade_cart_guest";
    var OWNER_KEY = "cartcade_cloud_cart_user";
    var activeCartId = null;
    var activeUserId = null;
    var writeQueue = Promise.resolve();
    var ready = Promise.resolve(null);

    function cleanItems(items) {
        if (!Array.isArray(items)) return [];
        var merged = new Map();
        items.forEach(function (item) {
            var productId = Number(item && item.productId);
            var quantity = Math.floor(Number(item && item.qty) || 0);
            if (!Number.isSafeInteger(productId) || productId <= 0 || quantity <= 0) return;
            merged.set(productId, Math.min(999, (merged.get(productId) || 0) + quantity));
        });
        return Array.from(merged.entries()).map(function (entry) {
            return { productId: entry[0], qty: entry[1] };
        });
    }

    function getCachedItems() {
        try {
            return cleanItems(window.CartCade.getCart());
        } catch (error) {
            console.error("Unable to read the local Cartcade cart:", error);
            return [];
        }
    }

    function saveLocal(items) {
        var normalized = cleanItems(items);
        localStorage.setItem("cartcade_cart", JSON.stringify(normalized));
        return normalized;
    }

    async function ensureRemoteCart(userId) {
        var lookup = await client
            .from("carts")
            .select("id")
            .eq("user_id", userId)
            .maybeSingle();
        if (lookup.error) throw lookup.error;
        if (lookup.data) return lookup.data.id;

        var created = await client
            .from("carts")
            .insert({ user_id: userId })
            .select("id")
            .single();
        if (created.error) throw created.error;
        return created.data.id;
    }

    async function readRemoteItems(cartId) {
        var result = await client
            .from("cart_items")
            .select("product_id, quantity")
            .eq("cart_id", cartId);
        if (result.error) throw result.error;
        return (result.data || []).map(function (row) {
            return { productId: Number(row.product_id), qty: Number(row.quantity) };
        });
    }

    async function writeRemoteItems(items) {
        if (!client || !activeCartId || !activeUserId) return;
        var normalized = cleanItems(items);
        if (normalized.length === 0) {
            var cleared = await client.from("cart_items").delete().eq("cart_id", activeCartId);
            if (cleared.error) throw cleared.error;
            return;
        }

        var rows = normalized.map(function (item) {
            return {
                cart_id: activeCartId,
                product_id: item.productId,
                quantity: item.qty
            };
        });
        var saved = await client
            .from("cart_items")
            .upsert(rows, { onConflict: "cart_id,product_id" });
        if (saved.error) throw saved.error;

        var ids = normalized.map(function (item) { return item.productId; });
        var stale = await client
            .from("cart_items")
            .delete()
            .eq("cart_id", activeCartId)
            .not("product_id", "in", "(" + ids.join(",") + ")");
        if (stale.error) throw stale.error;
    }

    function sync(items) {
        var normalized = cleanItems(items);
        if (!client || !activeCartId || !activeUserId) {
            try {
                if (!activeUserId) localStorage.setItem(GUEST_KEY, JSON.stringify(normalized));
            } catch (error) {
                console.error("Unable to save the guest cart backup:", error);
            }
            return Promise.resolve();
        }

        writeQueue = writeQueue
            .catch(function () { /* Keep later cart changes from being blocked by an earlier failure. */ })
            .then(function () { return writeRemoteItems(normalized); })
            .catch(function (error) {
                console.error("Unable to sync the Cartcade cart with Supabase:", error);
            });
        return writeQueue;
    }

    async function initialize() {
        if (!client || !auth) return null;
        if (auth.ready) await auth.ready;
        var profile = typeof auth.getProfile === "function" ? auth.getProfile() : null;

        if (!profile || !profile.id) {
            activeCartId = null;
            activeUserId = null;
            var guest = getCachedItems();
            localStorage.setItem(GUEST_KEY, JSON.stringify(guest));
            return null;
        }

        activeUserId = String(profile.id);
        var previousOwner = localStorage.getItem(OWNER_KEY);
        var currentLocal = getCachedItems();
        var guestBackup = [];
        try {
            guestBackup = cleanItems(JSON.parse(localStorage.getItem(GUEST_KEY) || "[]"));
        } catch (error) {
            guestBackup = [];
        }

        // If this browser is switching from a different account, never expose that account's cached cart.
        if (previousOwner && previousOwner !== activeUserId) {
            currentLocal = guestBackup;
            saveLocal(currentLocal);
        }

        activeCartId = await ensureRemoteCart(activeUserId);
        var remoteItems = await readRemoteItems(activeCartId);

        if (remoteItems.length > 0) {
            saveLocal(remoteItems);
        } else {
            var migrationItems = previousOwner === activeUserId ? currentLocal : (guestBackup.length ? guestBackup : currentLocal);
            saveLocal(migrationItems);
            if (migrationItems.length > 0) await writeRemoteItems(migrationItems);
        }

        localStorage.setItem(OWNER_KEY, activeUserId);
        return getCachedItems();
    }

    ready = initialize().catch(function (error) {
        console.error("Unable to initialize the Cartcade cloud cart. Local cart remains available:", error);
        return null;
    });

    if (client && client.auth && typeof client.auth.onAuthStateChange === "function") {
        client.auth.onAuthStateChange(function (event, session) {
            if (event === "SIGNED_OUT" || !session) {
                activeCartId = null;
                activeUserId = null;
                localStorage.removeItem(OWNER_KEY);
                try {
                    var guest = cleanItems(JSON.parse(localStorage.getItem(GUEST_KEY) || "[]"));
                    saveLocal(guest);
                } catch (error) {
                    saveLocal([]);
                }
            } else if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
                ready = initialize().catch(function (error) {
                    console.error("Unable to initialize the signed-in Cartcade cart:", error);
                    return null;
                });
            }
        });
    }

    window.CartCadeCloudCart = {
        ready: ready,
        sync: sync,
        flush: function () { return writeQueue; },
        getActiveUserId: function () { return activeUserId; }
    };
})();
