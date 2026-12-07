// Handles the password recovery link sent by Supabase.
(function () {
    "use strict";

    var client = window.cartcadeSupabase;
    var form = document.getElementById("updatePasswordForm");
    var status = document.getElementById("recovery-status");
    var message = document.getElementById("form-message");
    var recoveryReady = false;

    function showMessage(text, isError) {
        message.textContent = text;
        message.hidden = false;
        message.classList.toggle("error", Boolean(isError));
    }

    function showRecoveryForm() {
        recoveryReady = true;
        form.hidden = false;
        status.hidden = true;
    }

    document.querySelectorAll(".password-toggle").forEach(function (button) {
        button.addEventListener("click", function () {
            var input = document.getElementById(this.dataset.target);
            input.type = input.type === "password" ? "text" : "password";
            this.textContent = input.type === "password" ? "SHOW" : "HIDE";
        });
    });

    if (!client || !form) {
        status.textContent = "Supabase could not be loaded. Check your connection and request a new reset link.";
        status.classList.add("error");
        return;
    }

    client.auth.onAuthStateChange(function (event) {
        if (event === "PASSWORD_RECOVERY") {
            showRecoveryForm();
        }
    });

    // The password recovery link may have been processed before this page script runs.
    client.auth.getSession().then(function (result) {
        var isRecoveryLink = window.location.hash.indexOf("type=recovery") !== -1;
        if (isRecoveryLink && result.data && result.data.session) {
            showRecoveryForm();
        } else if (!recoveryReady) {
            status.textContent = "This password reset link is invalid or has expired. Return to Log In and request a new link.";
            status.classList.add("error");
        }
    }).catch(function () {
        status.textContent = "We couldn't verify this link. Return to Log In and request a new one.";
        status.classList.add("error");
    });

    form.addEventListener("submit", async function (event) {
        event.preventDefault();
        if (!recoveryReady) return;

        var password = document.getElementById("new-password").value;
        var confirmation = document.getElementById("confirm-password").value;
        var submit = form.querySelector('[type="submit"]');

        if (password.length < 8) {
            showMessage("Your password must be at least 8 characters long.", true);
            return;
        }
        if (password !== confirmation) {
            showMessage("Your passwords do not match.", true);
            return;
        }

        submit.disabled = true;
        submit.textContent = "SAVING...";
        try {
            var result = await client.auth.updateUser({ password: password });
            if (result.error) throw result.error;

            form.hidden = true;
            await client.auth.signOut();
            status.textContent = "Your password has been updated. You can now log in using your new password.";
            status.classList.remove("error");
            status.hidden = false;
        } catch (error) {
            showMessage(error.message || "We couldn't update your password. Please request a new reset link.", true);
            submit.disabled = false;
            submit.textContent = "SAVE PASSWORD";
        }
    });
})();
