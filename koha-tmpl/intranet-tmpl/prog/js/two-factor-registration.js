/* Two-factor setup in the staff profile and at login. */
$(function () {
    const form = $("#registration-form");
    if (!form.length) return;

    const profile = $("#registration-status");
    const app = $("#use-app-2FA");
    const email = $("#use-email-2FA");
    const emailLabel = email.text();
    const pin = $("#pin_code");
    const progress = $("#registration-progress");
    const errors = form.find("#errors");
    const controls = form.find("button, input");
    let mode;
    let qrRequest;

    function post(path, message, data) {
        errors.hide();
        progress.text(message);
        controls.prop("disabled", true);
        return $.ajax({
            type: "POST",
            url: "/api/v1/auth/two-factor/registration" + path,
            data,
            dataType: "json",
            timeout: 30000,
        }).always(() => {
            progress.empty();
            controls.prop("disabled", false);
        });
    }

    function showMode(method) {
        mode = method;
        form.find(".authenticator-only").toggle(mode === "app");
        $("#email-registration-info").toggle(mode === "email");
        $("#registration-pin, #register-2FA").toggle(!!mode);
        pin.val("");
        app.toggle(mode !== "app");
        email.text(mode === "email" ? __("Send another code") : emailLabel);
    }

    function showError(xhr, message, focus) {
        if (
            xhr?.status === 401 ||
            xhr?.responseJSON?.error === "session_required"
        ) {
            controls.prop("disabled", true);
            $("#registration-login").show().find("a").trigger("focus");
            return;
        }
        errors.text(message).show();
        focus.trigger("focus");
    }

    function loadApp() {
        profile.hide();
        form.show();
        showMode(null);
        app.hide();

        function failed(xhr) {
            app.show();
            showError(
                xhr,
                __("The QR code could not be loaded. Please try again."),
                app
            );
        }

        qrRequest = post("", __("Loading the QR code..."));
        // Requesting an email code does not depend on the QR response.
        email.prop("disabled", false);
        qrRequest
            .done(data => {
                if (!data?.qr_code || !data.secret32) return failed();
                $("#qr_code").attr("src", data.qr_code);
                $("#issuer").text(data.issuer);
                $("#key_id").text(data.key_id);
                $("#key_secret").text(data.secret32);
                $("#secret32").val(data.secret32);
                showMode("app");
                if (!form.find(":focus").length) pin.trigger("focus");
            })
            .fail((xhr, status) => {
                if (status !== "abort") failed(xhr);
            })
            .always(() => {
                qrRequest = null;
            });
    }

    email.on("click", function () {
        if (qrRequest) {
            qrRequest.abort();
            app.show();
        }
        post("/email", __("Sending a code by email..."))
            .done(() => {
                $("#qr_code").removeAttr("src");
                $("#secret32").val("");
                $("#key_secret").empty();
                showMode("email");
                pin.trigger("focus");
            })
            .fail(xhr => {
                const message =
                    xhr.responseJSON?.error === "no_email"
                        ? __("You do not have an email address defined.")
                        : __(
                              "The code could not be sent by email. Please try again."
                          );
                showError(xhr, message, email);
            });
    });

    form.on("submit", function (event) {
        event.preventDefault();
        if (!mode || pin.prop("disabled")) return;
        const data = { pin_code: pin.val() };
        if (mode === "app") data.secret32 = $("#secret32").val();
        const path = mode === "email" ? "/email/verification" : "/verification";
        post(path, __("Checking the code..."), data)
            .done(() => {
                if (!profile.length) {
                    alert(
                        __(
                            "Two-factor authentication correctly configured. You will be redirected to the login screen."
                        )
                    );
                }
                window.location.assign(form[0].dataset.nextPage);
            })
            .fail(xhr => {
                const reason = xhr.responseJSON?.error;
                if (reason === "no_pending_registration") {
                    showMode(null);
                    showError(
                        xhr,
                        __("Please request another code by email."),
                        email
                    );
                    return;
                }
                const message =
                    reason === "Invalid pin"
                        ? __("Invalid PIN code")
                        : __(
                              "The code could not be verified. Please try again."
                          );
                showError(xhr, message, pin);
            });
    });

    $("#enable-2FA, #use-app-2FA").on("click", loadApp);
    if (!profile.length) loadApp();
});
