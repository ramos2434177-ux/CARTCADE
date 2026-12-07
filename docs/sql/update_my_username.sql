-- Allow a signed-in customer to update only their own username.
-- This function does not allow customers to change their role or coin balance.
CREATE OR REPLACE FUNCTION public.update_my_username(new_username TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    current_user_id UUID := auth.uid();
    clean_username TEXT := btrim(new_username);
BEGIN
    IF current_user_id IS NULL THEN
        RAISE EXCEPTION 'You must be signed in to update your profile.';
    END IF;

    IF clean_username IS NULL OR char_length(clean_username) < 3 OR char_length(clean_username) > 30 THEN
        RAISE EXCEPTION 'Username must be between 3 and 30 characters.';
    END IF;

    UPDATE public.profiles
    SET username = clean_username
    WHERE id = current_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Customer profile not found.';
    END IF;

    RETURN clean_username;
EXCEPTION
    WHEN unique_violation THEN
        RAISE EXCEPTION 'That username is already taken.';
END;
$$;

REVOKE ALL ON FUNCTION public.update_my_username(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_my_username(TEXT) TO authenticated;
