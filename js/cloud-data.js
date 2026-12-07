// CARTCADE - shared orders, Shop Coins, vouchers, and player progression.
// Guest activity remains local; signed-in customer records are stored in Supabase.
(function () {
    "use strict";

    var client = window.cartcadeSupabase;
    var auth = window.CartCadeSupabaseAuth;
    var ready = Promise.resolve(null);

    function currentUser() {
        return auth && typeof auth.getProfile === "function" ? auth.getProfile() : null;
    }

    function updateCachedCoins(coins) {
        var profile = currentUser();
        if (!profile) return;
        profile.coins = Math.max(0, Math.floor(Number(coins) || 0));
        localStorage.setItem("cartcade_supabase_profile", JSON.stringify(profile));
        window.dispatchEvent(new CustomEvent("cartcade:coins-updated", { detail: { balance: profile.coins } }));
    }

    function mapOrder(row) {
        return {
            id: row.id,
            orderNumber: row.order_number,
            trackingCode: row.tracking_code,
            userId: row.user_id,
            items: Array.isArray(row.items) ? row.items : [],
            subtotal: Number(row.subtotal) || 0,
            shipping: Number(row.shipping) || 0,
            discount: Number(row.discount) || 0,
            voucherCode: row.voucher_code || null,
            total: Number(row.total) || 0,
            customer: row.customer || {},
            paymentMethod: row.payment_method || "Cash on Delivery",
            paymentType: row.payment_type || "cod",
            paymentProvider: row.payment_provider || null,
            paymentStatus: row.payment_status || "Pending",
            paymentReference: row.payment_reference || null,
            paymentSimulation: Boolean(row.payment_simulation),
            paymentHistory: row.payment_history || [],
            deliveryStatus: row.delivery_status || "Processing",
            statusHistory: row.status_history || [],
            stockDeductedAt: row.stock_deducted_at,
            stockRestoredAt: row.stock_restored_at,
            status: row.delivery_status || "Processing",
            date: row.created_at,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
            cloudOrder: true
        };
    }

    function mergeOrders(remoteOrders) {
        var local = [];
        try { local = CartCade.getOrders(); } catch (error) { local = []; }
        if (!Array.isArray(local)) local = [];
        var user = currentUser();
        var merged = (remoteOrders || []).slice();
        local.forEach(function (order) {
            if (!order || (user && String(order.userId) !== String(user.id))) return;
            if (!merged.some(function (item) { return String(item.orderNumber) === String(order.orderNumber); })) merged.push(order);
        });
        merged.sort(function (a, b) { return new Date(b.date || b.createdAt || 0) - new Date(a.date || a.createdAt || 0); });
        CartCade.saveOrders(merged);
    }

    async function refreshProducts() {
        if (!client || !window.mapSupabaseCartCadeProduct) return;
        var result = await client.from("products")
            .select("id, name, category, price, sale_price, badge, stock, image_url, alt, description, features, is_active")
            .order("id", { ascending: true });
        if (result.error) throw result.error;
        var products = (result.data || []).filter(function (row) { return row.is_active !== false; }).map(window.mapSupabaseCartCadeProduct);
        window.CartCadeProducts = products;
        if (CartCade && typeof CartCade.saveProducts === "function") CartCade.saveProducts(products);
    }

    async function hydrate() {
        if (!client || !auth) return null;
        if (auth.ready) await auth.ready;
        var user = currentUser();
        if (!user || !user.id) return null;

        var profileResult = await client.from("profiles").select("coins").eq("id", user.id).single();
        if (!profileResult.error && profileResult.data) {
            var databaseCoins = Math.max(0, Number(profileResult.data.coins) || 0);
            var previousLocalCoins = Math.max(0, Number(user.coins) || 0);
            if (databaseCoins === 0 && previousLocalCoins > 0) {
                var imported = await client.rpc("cartcade_import_legacy_coins", { p_balance: previousLocalCoins });
                if (!imported.error) databaseCoins = Number(imported.data) || 0;
                else console.error("Unable to migrate the existing local Shop Coin balance:", imported.error);
            }
            updateCachedCoins(databaseCoins);
        }

        var results = await Promise.all([
            client.from("cartcade_orders").select("*").order("created_at", { ascending: false }),
            client.from("cartcade_user_vouchers").select("*").order("redeemed_at", { ascending: false }),
            client.from("cartcade_reward_history").select("*").order("created_at", { ascending: false }).limit(100),
            client.from("cartcade_user_progress").select("progress").eq("user_id", user.id).maybeSingle()
        ]);
        if (!results[0].error) mergeOrders((results[0].data || []).map(mapOrder));
        else console.error("Unable to load shared Cartcade orders:", results[0].error);

        if (!results[1].error) {
            var vouchers = (results[1].data || []).map(function (row) {
                return { code: row.code, discount: Number(row.discount), cost: Number(row.cost), redeemedAt: row.redeemed_at, usedAt: row.used_at, usedOrderNumber: row.used_order_number };
            });
            var existingVouchers = CartCade.getVouchers();
            if (vouchers.length > 0 || existingVouchers.length === 0) {
                var mergedVouchers = vouchers.slice();
                existingVouchers.forEach(function (voucher) {
                    if (!mergedVouchers.some(function (item) { return item.code === voucher.code; })) mergedVouchers.push(voucher);
                });
                localStorage.setItem("cartcade_vouchers_user_" + user.id, JSON.stringify(mergedVouchers));
            }
        } else console.error("Unable to load Cartcade vouchers:", results[1].error);

        if (!results[2].error) {
            var history = (results[2].data || []).map(function (row) {
                return { type: row.type, activity: row.activity, game: row.game, coins: Number(row.coins), score: row.score === null ? null : Number(row.score), description: row.description || "", userId: row.user_id, date: row.created_at };
            });
            var oldHistory = [];
            try { oldHistory = JSON.parse(localStorage.getItem("shoprpgRewardHistory") || "[]"); } catch (error) { oldHistory = []; }
            oldHistory = Array.isArray(oldHistory) ? oldHistory : [];
            var legacyUserHistory = oldHistory.filter(function (entry) { return String(entry.userId) === String(user.id); });
            legacyUserHistory.forEach(function (entry) {
                var duplicate = history.some(function (saved) {
                    var sameDetails = saved.type === entry.type && saved.activity === entry.activity && saved.game === entry.game &&
                        Number(saved.coins) === Number(entry.coins) && String(saved.description || "") === String(entry.description || "");
                    var closeTime = Math.abs(new Date(saved.date).getTime() - new Date(entry.date).getTime()) < 15000;
                    return sameDetails && closeTime;
                });
                if (!duplicate) history.push(entry);
            });
            oldHistory = oldHistory.filter(function (entry) { return String(entry.userId) !== String(user.id); });
            localStorage.setItem("shoprpgRewardHistory", JSON.stringify(history.concat(oldHistory).slice(0, 200)));
        } else console.error("Unable to load Cartcade reward history:", results[2].error);

        if (!results[3].error && results[3].data && results[3].data.progress) {
            localStorage.setItem("cartcade_progress_user_" + user.id, JSON.stringify(results[3].data.progress));
        } else if (!results[3].error && CartCade && typeof CartCade.getProgress === "function") {
            await client.from("cartcade_user_progress").upsert({ user_id: user.id, progress: CartCade.getProgress(), updated_at: new Date().toISOString() }, { onConflict: "user_id" });
        } else if (results[3].error) console.error("Unable to load Cartcade player progress:", results[3].error);

        return user;
    }

    ready = hydrate().catch(function (error) {
        console.error("Cartcade cloud data could not be loaded. Local data remains available:", error);
        return null;
    });

    var api = {
        ready: ready,
        isSignedIn: function () { return Boolean(currentUser() && client); },

        placeOrder: async function (order) {
            await ready;
            if (!this.isSignedIn()) throw new Error("Sign in before placing an online order.");
            var payload = {
                items: (order.items || []).map(function (item) { return { productId: Number(item.productId), quantity: Number(item.quantity) }; }),
                customer: order.customer || {},
                paymentMethod: order.paymentMethod,
                paymentType: order.paymentType,
                paymentProvider: order.paymentProvider,
                paymentStatus: order.paymentStatus,
                paymentReference: order.paymentReference,
                paymentSimulation: Boolean(order.paymentSimulation),
                voucherCode: order.voucherCode || null
            };
            var result = await client.rpc("cartcade_place_order", { p_order: payload });
            if (result.error) throw result.error;
            var savedOrder = result.data;
            if (!savedOrder || !savedOrder.orderNumber) throw new Error("Supabase did not return the saved order.");
            var orders = CartCade.getOrders();
            orders = Array.isArray(orders) ? orders.filter(function (entry) { return String(entry.orderNumber) !== String(savedOrder.orderNumber); }) : [];
            orders.unshift(savedOrder);
            CartCade.saveOrders(orders);
            try { await refreshProducts(); } catch (refreshError) {
                console.error("The order was saved, but the product stock display could not refresh:", refreshError);
            }
            return savedOrder;
        },

        changeCoins: async function (amount, type, details) {
            await ready;
            if (!this.isSignedIn() || Number(amount) <= 0) return null;
            var info = details || {};
            var requestId = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : (String(Date.now()) + "-" + Math.random().toString(16).slice(2));
            var result = await client.rpc("cartcade_change_coins", {
                p_amount: Math.floor(Number(amount)),
                p_type: type,
                p_activity: String(info.activity || info.game || "MINI-GAME"),
                p_game: String(info.game || info.activity || "MINI-GAME"),
                p_score: Number.isFinite(Number(info.score)) ? Number(info.score) : null,
                p_description: String(info.description || ""),
                p_request_id: requestId
            });
            if (result.error) {
                var latest = await client.from("profiles").select("coins").eq("id", currentUser().id).single();
                if (!latest.error) updateCachedCoins(latest.data.coins);
                throw result.error;
            }
            updateCachedCoins(result.data);
            return result.data;
        },

        redeemVoucher: async function (discount, cost) {
            await ready;
            if (!this.isSignedIn()) throw new Error("Sign in to redeem a voucher to your account.");
            var result = await client.rpc("cartcade_redeem_voucher", { p_discount: Number(discount), p_cost: Number(cost) });
            if (result.error) throw result.error;
            updateCachedCoins(result.data.coins);
            var row = result.data.voucher;
            var voucher = { code: row.code, discount: Number(row.discount), cost: Number(row.cost), redeemedAt: row.redeemed_at, usedAt: row.used_at, usedOrderNumber: row.used_order_number };
            var vouchers = CartCade.getVouchers();
            vouchers.unshift(voucher);
            CartCade.saveVouchers(vouchers);
            CartCade.addRewardHistory({ type: "spent", activity: "VOUCHER REDEMPTION", game: "REWARDS", coins: cost, description: Number(discount) + "% OFF voucher" });
            return voucher;
        },

        saveProgress: async function (progress) {
            await ready;
            var user = currentUser();
            if (!user || !client) return;
            var result = await client.from("cartcade_user_progress").upsert({ user_id: user.id, progress: progress, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
            if (result.error) console.error("Unable to save Cartcade player progress:", result.error);
        },

        updateOrderStatus: async function (orderId, paymentStatus, deliveryStatus) {
            var result = await client.rpc("cartcade_update_order_status", {
                p_order_id: Number(orderId),
                p_payment_status: paymentStatus,
                p_delivery_status: deliveryStatus
            });
            if (result.error) throw result.error;
            var order = result.data;
            var orders = CartCade.getOrders();
            var index = orders.findIndex(function (entry) { return String(entry.id) === String(order.id); });
            if (index >= 0) orders[index] = order; else orders.unshift(order);
            CartCade.saveOrders(orders);
            try { await refreshProducts(); } catch (refreshError) {
                console.error("The order status was saved, but the product stock display could not refresh:", refreshError);
            }
            return order;
        },

        refreshOrders: async function () {
            if (!this.isSignedIn()) return;
            var result = await client.from("cartcade_orders").select("*").order("created_at", { ascending: false });
            if (result.error) throw result.error;
            mergeOrders((result.data || []).map(mapOrder));
        }
    };

    // Keep the existing synchronous local cache APIs while mirroring XP/progression remotely.
    if (window.CartCade && typeof CartCade.saveProgress === "function") {
        var saveProgressLocal = CartCade.saveProgress;
        CartCade.saveProgress = function (progress) {
            var saved = saveProgressLocal(progress);
            if (saved && currentUser()) api.saveProgress(progress).catch(function (error) { console.error("Cartcade progress sync failed:", error); });
            return saved;
        };
    }

    window.CartCadeCloudData = api;
})();
