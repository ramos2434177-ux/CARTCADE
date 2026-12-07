-- CARTCADE: remaining shared data migration (orders, rewards, vouchers, progress)
-- Run once in Supabase Dashboard > SQL Editor > New query.
-- Requires the existing public.profiles (id, role, coins) and public.products tables.
-- Uses Supabase Auth. Never put a service_role key in the website.

CREATE TABLE IF NOT EXISTS public.cartcade_orders (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    order_number TEXT NOT NULL UNIQUE,
    tracking_code TEXT NOT NULL,
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    subtotal NUMERIC(12,2) NOT NULL DEFAULT 0,
    shipping NUMERIC(12,2) NOT NULL DEFAULT 0,
    discount NUMERIC(12,2) NOT NULL DEFAULT 0,
    voucher_code TEXT,
    total NUMERIC(12,2) NOT NULL DEFAULT 0,
    customer JSONB NOT NULL DEFAULT '{}'::jsonb,
    payment_method TEXT NOT NULL DEFAULT 'Cash on Delivery',
    payment_type TEXT NOT NULL DEFAULT 'cod',
    payment_provider TEXT,
    payment_status TEXT NOT NULL DEFAULT 'Pending',
    payment_reference TEXT,
    payment_simulation BOOLEAN NOT NULL DEFAULT FALSE,
    payment_history JSONB NOT NULL DEFAULT '[]'::jsonb,
    delivery_status TEXT NOT NULL DEFAULT 'Processing',
    status_history JSONB NOT NULL DEFAULT '[]'::jsonb,
    stock_deducted_at TIMESTAMPTZ,
    stock_restored_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS cartcade_orders_user_date_idx ON public.cartcade_orders(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.cartcade_user_vouchers (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    code TEXT NOT NULL UNIQUE,
    discount INTEGER NOT NULL CHECK (discount BETWEEN 1 AND 100),
    cost INTEGER NOT NULL CHECK (cost > 0),
    redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    used_at TIMESTAMPTZ,
    used_order_number TEXT
);
CREATE INDEX IF NOT EXISTS cartcade_vouchers_user_idx ON public.cartcade_user_vouchers(user_id, redeemed_at DESC);

CREATE TABLE IF NOT EXISTS public.cartcade_reward_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    request_id UUID NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('earned','spent')),
    activity TEXT NOT NULL,
    game TEXT NOT NULL,
    coins INTEGER NOT NULL CHECK (coins >= 0),
    score NUMERIC,
    description TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, request_id)
);
CREATE INDEX IF NOT EXISTS cartcade_reward_history_user_date_idx ON public.cartcade_reward_history(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.cartcade_user_progress (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    progress JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.cartcade_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cartcade_user_vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cartcade_reward_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cartcade_user_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Customers and admins can read Cartcade orders" ON public.cartcade_orders;
CREATE POLICY "Customers and admins can read Cartcade orders" ON public.cartcade_orders
FOR SELECT TO authenticated
USING (user_id = auth.uid() OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'));
DROP POLICY IF EXISTS "Admins can update Cartcade orders" ON public.cartcade_orders;
CREATE POLICY "Admins can update Cartcade orders" ON public.cartcade_orders
FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'))
WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'));

DROP POLICY IF EXISTS "Customers can read their Cartcade vouchers" ON public.cartcade_user_vouchers;
CREATE POLICY "Customers can read their Cartcade vouchers" ON public.cartcade_user_vouchers
FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Customers can read their Cartcade reward history" ON public.cartcade_reward_history;
CREATE POLICY "Customers can read their Cartcade reward history" ON public.cartcade_reward_history
FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Customers manage their Cartcade progress" ON public.cartcade_user_progress;
CREATE POLICY "Customers manage their Cartcade progress" ON public.cartcade_user_progress
FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Atomic reward balance update and matching history entry.
CREATE OR REPLACE FUNCTION public.cartcade_change_coins(
    p_amount INTEGER,
    p_type TEXT,
    p_activity TEXT DEFAULT 'MINI-GAME',
    p_game TEXT DEFAULT 'MINI-GAME',
    p_score NUMERIC DEFAULT NULL,
    p_description TEXT DEFAULT '',
    p_request_id UUID DEFAULT gen_random_uuid()
) RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_user UUID := auth.uid();
    v_balance INTEGER;
    v_delta INTEGER;
BEGIN
    IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in to update Shop Coins.'; END IF;
    IF p_type NOT IN ('earned','spent') OR p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'Invalid Shop Coins transaction.';
    END IF;
    IF EXISTS (SELECT 1 FROM public.cartcade_reward_history WHERE user_id = v_user AND request_id = p_request_id) THEN
        SELECT coins INTO v_balance FROM public.profiles WHERE id = v_user;
        RETURN COALESCE(v_balance, 0);
    END IF;
    v_delta := CASE WHEN p_type = 'earned' THEN p_amount ELSE -p_amount END;
    UPDATE public.profiles
       SET coins = COALESCE(coins, 0) + v_delta
     WHERE id = v_user AND (p_type = 'earned' OR COALESCE(coins, 0) >= p_amount)
     RETURNING coins INTO v_balance;
    IF NOT FOUND THEN RAISE EXCEPTION 'You do not have enough Shop Coins.'; END IF;
    INSERT INTO public.cartcade_reward_history(user_id, request_id, type, activity, game, coins, score, description)
    VALUES (v_user, p_request_id, p_type, COALESCE(NULLIF(p_activity,''),'MINI-GAME'), COALESCE(NULLIF(p_game,''),'MINI-GAME'), p_amount, p_score, COALESCE(p_description,''));
    RETURN v_balance;
END;
$$;
REVOKE ALL ON FUNCTION public.cartcade_change_coins(INTEGER,TEXT,TEXT,TEXT,NUMERIC,TEXT,UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cartcade_change_coins(INTEGER,TEXT,TEXT,TEXT,NUMERIC,TEXT,UUID) TO authenticated;

-- Preserve an existing browser-only Shop Coin balance once, only before any cloud coin history exists.
CREATE OR REPLACE FUNCTION public.cartcade_import_legacy_coins(p_balance INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_user UUID := auth.uid();
    v_balance INTEGER;
BEGIN
    IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in to migrate your Shop Coins.'; END IF;
    IF p_balance IS NULL OR p_balance < 0 OR p_balance > 100000 THEN RAISE EXCEPTION 'Invalid legacy Shop Coin balance.'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.cartcade_reward_history WHERE user_id = v_user)
       AND EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user AND COALESCE(coins,0) = 0) THEN
        UPDATE public.profiles SET coins = p_balance WHERE id = v_user RETURNING coins INTO v_balance;
        IF p_balance > 0 THEN
            INSERT INTO public.cartcade_reward_history(user_id, request_id, type, activity, game, coins, description)
            VALUES (v_user, gen_random_uuid(), 'earned', 'LEGACY BALANCE IMPORT', 'CARTCADE', p_balance, 'Existing local Shop Coin balance carried into the shared account.');
        END IF;
    ELSE
        SELECT COALESCE(coins,0) INTO v_balance FROM public.profiles WHERE id = v_user;
    END IF;
    RETURN COALESCE(v_balance,0);
END;
$$;
REVOKE ALL ON FUNCTION public.cartcade_import_legacy_coins(INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cartcade_import_legacy_coins(INTEGER) TO authenticated;

-- Redeem a voucher and deduct its Shop Coins in one database transaction.
CREATE OR REPLACE FUNCTION public.cartcade_redeem_voucher(p_discount INTEGER, p_cost INTEGER)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_user UUID := auth.uid();
    v_balance INTEGER;
    v_code TEXT;
    v_row public.cartcade_user_vouchers%ROWTYPE;
    v_request UUID := gen_random_uuid();
BEGIN
    IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in to redeem a voucher.'; END IF;
    IF p_discount < 1 OR p_discount > 100 OR p_cost <= 0 THEN RAISE EXCEPTION 'Invalid voucher selection.'; END IF;
    UPDATE public.profiles SET coins = COALESCE(coins,0) - p_cost
     WHERE id = v_user AND COALESCE(coins,0) >= p_cost
     RETURNING coins INTO v_balance;
    IF NOT FOUND THEN RAISE EXCEPTION 'You do not have enough Shop Coins.'; END IF;
    v_code := 'CART' || p_discount::TEXT || '-' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::TEXT,'-','') FROM 1 FOR 10));
    INSERT INTO public.cartcade_user_vouchers(user_id, code, discount, cost)
    VALUES (v_user, v_code, p_discount, p_cost) RETURNING * INTO v_row;
    INSERT INTO public.cartcade_reward_history(user_id, request_id, type, activity, game, coins, description)
    VALUES (v_user, v_request, 'spent', 'VOUCHER REDEMPTION', 'REWARDS', p_cost, p_discount::TEXT || '% OFF voucher');
    RETURN jsonb_build_object('voucher', to_jsonb(v_row), 'coins', v_balance);
END;
$$;
REVOKE ALL ON FUNCTION public.cartcade_redeem_voucher(INTEGER,INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cartcade_redeem_voucher(INTEGER,INTEGER) TO authenticated;

-- Authenticated checkout. Prices, vouchers, and inventory are checked server-side.
CREATE OR REPLACE FUNCTION public.cartcade_place_order(p_order JSONB)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_user UUID := auth.uid();
    v_item JSONB;
    v_product public.products%ROWTYPE;
    v_qty INTEGER;
    v_price NUMERIC(12,2);
    v_subtotal NUMERIC(12,2) := 0;
    v_discount NUMERIC(12,2) := 0;
    v_total NUMERIC(12,2);
    v_voucher public.cartcade_user_vouchers%ROWTYPE;
    v_code TEXT;
    v_items JSONB := '[]'::jsonb;
    v_order public.cartcade_orders%ROWTYPE;
    v_now TIMESTAMPTZ := NOW();
    v_order_number TEXT;
    v_tracking TEXT;
BEGIN
    IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in before placing an online order.'; END IF;
    IF COALESCE(jsonb_typeof(p_order->'items'), '') <> 'array' OR jsonb_array_length(COALESCE(p_order->'items','[]'::jsonb)) = 0 THEN
        RAISE EXCEPTION 'Your cart is empty.';
    END IF;

    FOR v_item IN SELECT value FROM jsonb_array_elements(p_order->'items') LOOP
        v_qty := GREATEST(0, LEAST(999, COALESCE((v_item->>'quantity')::INTEGER, 0)));
        IF v_qty <= 0 THEN RAISE EXCEPTION 'Invalid item quantity.'; END IF;
        SELECT * INTO v_product FROM public.products
         WHERE id = (v_item->>'productId')::BIGINT AND COALESCE(is_active, TRUE) = TRUE
         FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'A product in your cart is no longer available.'; END IF;
        IF COALESCE(v_product.stock,0) < v_qty THEN
            RAISE EXCEPTION 'Not enough stock for %.', v_product.name;
        END IF;
        v_price := CASE WHEN v_product.sale_price IS NOT NULL AND v_product.sale_price > 0 AND v_product.sale_price < v_product.price
                        THEN v_product.sale_price ELSE v_product.price END;
        v_subtotal := v_subtotal + (v_price * v_qty);
        v_items := v_items || jsonb_build_array(jsonb_build_object(
            'productId', v_product.id,
            'name', v_product.name,
            'price', v_price,
            'quantity', v_qty,
            'lineTotal', ROUND(v_price * v_qty, 2),
            'image', COALESCE(v_product.image_url, '')
        ));
        UPDATE public.products SET stock = stock - v_qty WHERE id = v_product.id;
    END LOOP;

    v_code := NULLIF(BTRIM(p_order->>'voucherCode'), '');
    IF v_code IS NOT NULL THEN
        SELECT * INTO v_voucher FROM public.cartcade_user_vouchers
         WHERE user_id = v_user AND code = v_code AND used_at IS NULL
         FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'The selected voucher is no longer available.'; END IF;
        v_discount := ROUND(LEAST(v_subtotal, v_subtotal * v_voucher.discount / 100.0), 2);
    END IF;
    v_total := GREATEST(0, v_subtotal - v_discount);
    v_order_number := 'CC-' || FLOOR(EXTRACT(EPOCH FROM CLOCK_TIMESTAMP()) * 1000)::BIGINT::TEXT;
    v_tracking := 'CC-TRK-' || RIGHT(v_order_number, 8);

    INSERT INTO public.cartcade_orders(
        user_id, order_number, tracking_code, items, subtotal, shipping, discount, voucher_code, total,
        customer, payment_method, payment_type, payment_provider, payment_status, payment_reference,
        payment_simulation, payment_history, delivery_status, status_history, stock_deducted_at, created_at, updated_at
    ) VALUES (
        v_user, v_order_number, v_tracking, v_items, ROUND(v_subtotal,2), 0, v_discount, v_code, ROUND(v_total,2),
        COALESCE(p_order->'customer','{}'::jsonb),
        COALESCE(NULLIF(p_order->>'paymentMethod',''),'Cash on Delivery'),
        COALESCE(NULLIF(p_order->>'paymentType',''),'cod'),
        NULLIF(p_order->>'paymentProvider',''),
        COALESCE(NULLIF(p_order->>'paymentStatus',''),'Pending'),
        NULLIF(p_order->>'paymentReference',''),
        COALESCE((p_order->>'paymentSimulation')::BOOLEAN,FALSE),
        jsonb_build_array(jsonb_build_object('status',COALESCE(NULLIF(p_order->>'paymentStatus',''),'Pending'),'date',v_now,'note','Payment selection recorded.')),
        'Processing', jsonb_build_array(jsonb_build_object('status','Processing','date',v_now,'note','Order received and queued for processing.')),
        v_now, v_now, v_now
    ) RETURNING * INTO v_order;

    IF v_code IS NOT NULL THEN
        UPDATE public.cartcade_user_vouchers SET used_at = v_now, used_order_number = v_order_number WHERE id = v_voucher.id;
    END IF;

    RETURN jsonb_build_object(
        'id', v_order.id, 'orderNumber', v_order.order_number, 'trackingCode', v_order.tracking_code,
        'userId', v_user, 'items', v_order.items, 'subtotal', v_order.subtotal, 'shipping', v_order.shipping,
        'discount', v_order.discount, 'voucherCode', v_order.voucher_code, 'total', v_order.total,
        'customer', v_order.customer, 'paymentMethod', v_order.payment_method, 'paymentType', v_order.payment_type,
        'paymentProvider', v_order.payment_provider, 'paymentStatus', v_order.payment_status,
        'paymentReference', v_order.payment_reference, 'paymentSimulation', v_order.payment_simulation,
        'paymentHistory', v_order.payment_history, 'deliveryStatus', v_order.delivery_status,
        'statusHistory', v_order.status_history, 'stockDeductedAt', v_order.stock_deducted_at,
        'status', v_order.delivery_status, 'date', v_order.created_at, 'createdAt', v_order.created_at,
        'cloudOrder', TRUE
    );
END;
$$;
REVOKE ALL ON FUNCTION public.cartcade_place_order(JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cartcade_place_order(JSONB) TO authenticated;

-- Admin-only payment/delivery changes, including safe stock restoration on cancellation.
CREATE OR REPLACE FUNCTION public.cartcade_update_order_status(p_order_id BIGINT, p_payment_status TEXT, p_delivery_status TEXT)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_user UUID := auth.uid();
    v_role TEXT;
    v_order public.cartcade_orders%ROWTYPE;
    v_item JSONB;
    v_product public.products%ROWTYPE;
    v_qty INTEGER;
    v_now TIMESTAMPTZ := NOW();
    v_payment_history JSONB;
    v_status_history JSONB;
BEGIN
    SELECT role INTO v_role FROM public.profiles WHERE id = v_user;
    IF v_user IS NULL OR v_role <> 'admin' THEN RAISE EXCEPTION 'Administrator access is required.'; END IF;
    IF p_payment_status NOT IN ('Pending','Paid','Failed','Refunded') THEN RAISE EXCEPTION 'Invalid payment status.'; END IF;
    IF p_delivery_status NOT IN ('Processing','Packed','Shipped','Out for Delivery','Delivered','Cancelled') THEN RAISE EXCEPTION 'Invalid delivery status.'; END IF;
    SELECT * INTO v_order FROM public.cartcade_orders WHERE id = p_order_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Order not found.'; END IF;

    IF v_order.delivery_status <> 'Cancelled' AND p_delivery_status = 'Cancelled' AND v_order.stock_deducted_at IS NOT NULL AND v_order.stock_restored_at IS NULL THEN
        FOR v_item IN SELECT value FROM jsonb_array_elements(v_order.items) LOOP
            v_qty := (v_item->>'quantity')::INTEGER;
            UPDATE public.products SET stock = stock + v_qty WHERE id = (v_item->>'productId')::BIGINT;
        END LOOP;
        v_order.stock_restored_at := v_now;
    ELSIF v_order.delivery_status = 'Cancelled' AND p_delivery_status <> 'Cancelled' AND v_order.stock_restored_at IS NOT NULL THEN
        FOR v_item IN SELECT value FROM jsonb_array_elements(v_order.items) LOOP
            v_qty := (v_item->>'quantity')::INTEGER;
            SELECT * INTO v_product FROM public.products WHERE id = (v_item->>'productId')::BIGINT FOR UPDATE;
            IF NOT FOUND OR COALESCE(v_product.stock,0) < v_qty THEN
                RAISE EXCEPTION 'Not enough stock to reopen this order.';
            END IF;
            UPDATE public.products SET stock = stock - v_qty WHERE id = v_product.id;
        END LOOP;
        v_order.stock_restored_at := NULL;
    END IF;

    v_payment_history := v_order.payment_history;
    IF v_order.payment_status <> p_payment_status THEN
        v_payment_history := v_payment_history || jsonb_build_array(jsonb_build_object('status',p_payment_status,'date',v_now,'note','Payment status updated by the admin.'));
    END IF;
    v_status_history := v_order.status_history;
    IF v_order.delivery_status <> p_delivery_status THEN
        v_status_history := v_status_history || jsonb_build_array(jsonb_build_object('status',p_delivery_status,'date',v_now,'note',CASE WHEN p_delivery_status = 'Cancelled' THEN 'Order cancelled by the admin.' ELSE 'Delivery status updated by the admin.' END));
    END IF;

    UPDATE public.cartcade_orders SET
        payment_status = p_payment_status,
        delivery_status = p_delivery_status,
        payment_history = v_payment_history,
        status_history = v_status_history,
        stock_restored_at = v_order.stock_restored_at,
        updated_at = v_now
    WHERE id = p_order_id RETURNING * INTO v_order;

    RETURN jsonb_build_object(
        'id', v_order.id, 'orderNumber', v_order.order_number, 'trackingCode', v_order.tracking_code,
        'userId', v_order.user_id, 'items', v_order.items, 'subtotal', v_order.subtotal, 'shipping', v_order.shipping,
        'discount', v_order.discount, 'voucherCode', v_order.voucher_code, 'total', v_order.total,
        'customer', v_order.customer, 'paymentMethod', v_order.payment_method, 'paymentType', v_order.payment_type,
        'paymentProvider', v_order.payment_provider, 'paymentStatus', v_order.payment_status,
        'paymentReference', v_order.payment_reference, 'paymentSimulation', v_order.payment_simulation,
        'paymentHistory', v_order.payment_history, 'deliveryStatus', v_order.delivery_status,
        'statusHistory', v_order.status_history, 'stockDeductedAt', v_order.stock_deducted_at,
        'stockRestoredAt', v_order.stock_restored_at, 'status', v_order.delivery_status,
        'date', v_order.created_at, 'createdAt', v_order.created_at, 'updatedAt', v_order.updated_at, 'cloudOrder', TRUE
    );
END;
$$;
REVOKE ALL ON FUNCTION public.cartcade_update_order_status(BIGINT,TEXT,TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cartcade_update_order_status(BIGINT,TEXT,TEXT) TO authenticated;

GRANT SELECT ON public.cartcade_orders, public.cartcade_user_vouchers, public.cartcade_reward_history, public.cartcade_user_progress TO authenticated;
GRANT INSERT, UPDATE ON public.cartcade_user_progress TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.cartcade_orders_id_seq, public.cartcade_user_vouchers_id_seq TO authenticated;

-- After running this script, reload Cartcade. Existing product/cart/auth tables remain unchanged.
