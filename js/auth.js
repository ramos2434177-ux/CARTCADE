// Cartcade login and registration pages use Supabase Auth.
(function () {
    "use strict";

    var HOME_PAGE = "index.html";
    var requestedNextPage = new URLSearchParams(window.location.search).get("next");
    var AFTER_LOGIN_PAGE = requestedNextPage && /^[a-zA-Z0-9_-]+\.html$/.test(requestedNextPage) ? requestedNextPage : HOME_PAGE;
    var form = document.querySelector("[data-auth-form]");
    var message = document.getElementById("form-message");
    var emailInput = document.getElementById("email");
    var passwordInput = document.getElementById("password");
    var formType = form.dataset.authForm;
    var submitButton = form.querySelector('[type="submit"]');
    var forgotPasswordLink = document.getElementById("forgot-password-link");

    if (forgotPasswordLink) {
        forgotPasswordLink.addEventListener("click", async function (event) {
            event.preventDefault();
            var email = emailInput.value.trim().toLowerCase();

            if (!email) {
                showMessage("Enter your email address first, then select Forgot your password?", true);
                emailInput.focus();
                return;
            }

            forgotPasswordLink.textContent = "SENDING...";
            forgotPasswordLink.style.pointerEvents = "none";

            try {
                var client = window.cartcadeSupabase;
                if (!client) {
                    throw new Error("Supabase could not be initialized. Check your connection and reload.");
                }

                var redirectTo = new URL("update-password.html", window.location.href).toString();
                var result = await client.auth.resetPasswordForEmail(email, {
                    redirectTo: redirectTo
                });

                if (result.error) {
                    throw result.error;
                }

                showMessage("If an account exists for this email, a password reset link has been sent. Check your inbox and spam folder.", false);
            }
            catch (error) {
                showMessage(error.message || "We couldn't send the password reset email. Please try again.", true);
            }
            finally {
                forgotPasswordLink.textContent = "Forgot your password?";
                forgotPasswordLink.style.pointerEvents = "";
            }
        });
    }

    function showMessage(text, isError) {
        message.textContent = text;
        message.hidden = false;
        message.classList.toggle("error", Boolean(isError));
    }

    document.querySelectorAll(".password-toggle").forEach(function (button) {
        button.addEventListener("click", function () {
            var input = document.getElementById(this.dataset.target);
            if (input.type === "password") {
                input.type = "text";
                this.textContent = "HIDE";
            }
            else {
                input.type = "password";
                this.textContent = "SHOW";
            }
        });
    });

    async function initializePage() {
        if (!window.CartCadeSupabaseAuth) {
            showMessage("Supabase could not be loaded. Check your internet connection and reload this page.", true);
            submitButton.disabled = true;
            return;
        }

        await window.CartCadeSupabaseAuth.ready;

        if (formType === "login") {
            if (CartCade.getCurrentUser() !== null) {
                window.location.href = AFTER_LOGIN_PAGE;
                return;
            }

            var newEmail = sessionStorage.getItem("cartcade_new_account");
            var savedEmail = localStorage.getItem("cartcade_remember_email");
            var authMessage = sessionStorage.getItem("cartcade_auth_message");

            if (newEmail !== null) {
                emailInput.value = newEmail;
                sessionStorage.removeItem("cartcade_new_account");
            }
            else if (savedEmail !== null) {
                emailInput.value = savedEmail;
            }

            if (authMessage) {
                showMessage(authMessage, false);
                sessionStorage.removeItem("cartcade_auth_message");
            }
        }
    }

    form.addEventListener("submit", async function (event) {
        event.preventDefault();
        submitButton.disabled = true;
        submitButton.textContent = "PLEASE WAIT...";

        try {
            var email = emailInput.value.trim().toLowerCase();
            var password = passwordInput.value;

            if (formType === "register") {
                var username = document.getElementById("username").value.trim();
                var confirmPassword = document.getElementById("confirm").value;

                if (username.length < 3) {
                    showMessage("Username must be at least 3 characters.", true);
                    return;
                }
                if (password.length < 8) {
                    showMessage("Password must be at least 8 characters.", true);
                    return;
                }
                if (password !== confirmPassword) {
                    showMessage("Your passwords do not match.", true);
                    return;
                }

                var registration = await window.CartCadeSupabaseAuth.signUp(username, email, password);
                if (registration.error) {
                    showMessage(registration.error.message || "We couldn't create your account. Please try again.", true);
                    return;
                }

                sessionStorage.setItem("cartcade_new_account", email);
                if (registration.requiresEmailConfirmation) {
                    sessionStorage.setItem("cartcade_auth_message", "Account created. Check your email and confirm your address before logging in.");
                    window.location.href = "login.html";
                    return;
                }

                showMessage("Your account has been created. Redirecting to Cartcade...", false);
                window.location.href = AFTER_LOGIN_PAGE;
                return;
            }

            var login = await window.CartCadeSupabaseAuth.signIn(email, password);
            if (login.error) {
                showMessage(login.error.message || "Email or password is incorrect. Please try again.", true);
                return;
            }

            var rememberBox = document.getElementById("remember");
            if (rememberBox && rememberBox.checked) {
                localStorage.setItem("cartcade_remember_email", email);
            }
            else {
                localStorage.removeItem("cartcade_remember_email");
            }

            window.location.href = AFTER_LOGIN_PAGE;
        }
        catch (error) {
            console.error("Cartcade authentication error:", error);
            showMessage("Something went wrong while contacting Supabase. Check your connection and try again.", true);
        }
        finally {
            submitButton.disabled = false;
            submitButton.textContent = formType === "register" ? "CREATE ACCOUNT" : "LOG IN";
        }
    });

    initializePage().catch(function (error) {
        console.error("Unable to initialize Cartcade authentication:", error);
        showMessage("Unable to check your sign-in status. Reload the page and try again.", true);
    });
})();
