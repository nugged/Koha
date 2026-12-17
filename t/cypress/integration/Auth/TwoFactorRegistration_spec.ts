describe("Set up verification codes", () => {
    const profile = "/cgi-bin/koha/members/two_factor_auth.pl";
    const registration = "/api/v1/auth/two-factor/registration";
    const unavailable = { statusCode: 503, body: "Service unavailable" };
    const preferences = {
        TwoFactorAuthentication: "enabled",
        TwoFactorAuthenticationEmailFallback: "1",
    };
    let previous;
    const test_address = "two-factor-registration@example.invalid";
    let restore_email;

    beforeEach(() => {
        previous = [];
        restore_email = undefined;
        cy.login();
        cy.task("query", {
            sql: "SELECT variable, value FROM systempreferences WHERE variable IN (?, ?)",
            values: Object.keys(preferences),
        }).then(rows => {
            previous = rows;
        });
        Object.entries(preferences).forEach(([name, value]) =>
            cy.set_syspref(name, value)
        );
        // Supply a missing address only. All email requests are stubbed.
        cy.env(["kohaUsername"]).then(({ kohaUsername }) => {
            cy.task("query", {
                sql: "SELECT email FROM borrowers WHERE userid = ? AND (email IS NULL OR email = '')",
                values: [kohaUsername],
            }).then(rows => {
                if (!rows.length) return;
                restore_email = rows[0].email;
                cy.task("query", {
                    sql: "UPDATE borrowers SET email = ? WHERE userid = ? AND (email IS NULL OR email = '')",
                    values: [test_address, kohaUsername],
                });
            });
        });
        cy.intercept("POST", registration + "/email", {
            statusCode: 200,
            body: {},
        });
    });

    afterEach(() => {
        if (restore_email !== undefined) {
            cy.env(["kohaUsername"]).then(({ kohaUsername }) => {
                cy.task("query", {
                    sql: "UPDATE borrowers SET email = ? WHERE userid = ? AND email = ?",
                    values: [restore_email, kohaUsername, test_address],
                });
            });
        }
        previous.forEach(({ variable, value }) =>
            cy.set_syspref(variable, value)
        );
    });

    it("can retry without email and submit the PIN with Enter", () => {
        cy.set_syspref("TwoFactorAuthenticationEmailFallback", "0");
        cy.visit(profile);
        cy.intercept(
            { method: "POST", pathname: registration, times: 1 },
            unavailable
        );
        cy.get("#enable-2FA").click();
        cy.get("#errors").should("be.visible");
        cy.get("#use-email-2FA").should("not.exist");
        cy.get("#use-app-2FA").should("have.focus").click();
        cy.get("#qr_code").should("be.visible");
        cy.get("#pin_code").should("have.focus").type("1{enter}");
        cy.get("#errors").should("have.text", "Invalid PIN code");
        cy.get("#pin_code").should("have.focus");
        cy.get("#registration-form .cancel").click();
        cy.get("#enable-2FA").should("be.visible");
    });

    it("can submit an email code and request a replacement after a QR failure", () => {
        cy.visit(profile);
        cy.intercept("POST", registration, unavailable);
        cy.intercept(
            "POST",
            registration + "/email/verification",
            unavailable
        ).as("verifyEmail");
        cy.get("#enable-2FA").click();
        cy.get("#use-email-2FA").should("be.visible").click();
        cy.get("#email-registration-info").should("be.visible");
        cy.get("#qr_code").should("not.be.visible");
        cy.get("#pin_code").should("have.focus").type("1{enter}");
        cy.wait("@verifyEmail")
            .its("request.body")
            .should("not.contain", "secret32");
        cy.get("#errors")
            .should("be.visible")
            .and("not.contain", "Invalid PIN");
        cy.get("#pin_code").should("have.focus").and("have.value", "1");
        cy.intercept("POST", registration + "/email/verification", {
            statusCode: 400,
            body: { error: "no_pending_registration" },
        });
        cy.get("#register-2FA").click();
        cy.get("#use-email-2FA").should("have.focus").click();
        cy.get("#pin_code").should("have.focus").and("have.value", "");
    });

    it("keeps email available while the QR request is pending", () => {
        cy.visit(profile);
        cy.intercept("POST", registration, { delay: 1500, statusCode: 503 }).as(
            "loadApp"
        );
        cy.get("#enable-2FA").click();
        cy.get("#registration-progress").should("be.visible");
        cy.get("#use-email-2FA").click();
        cy.get("#email-registration-info").should("be.visible");
        cy.wait("@loadApp");
        cy.get("#errors").should("not.be.visible");
        cy.get("#pin_code").type("1");
        cy.get("#use-app-2FA").click();
        cy.get("#errors").should("be.visible");
        cy.get("#pin_code").should("have.value", "");
    });

    it("preserves app setup when email fails", () => {
        cy.visit(profile);
        cy.intercept("POST", registration + "/email", unavailable);
        cy.get("#enable-2FA").click();
        cy.get("#qr_code").should("be.visible");
        cy.get("#pin_code").type("1");
        cy.get("#use-email-2FA").click();
        cy.get("#errors").should("be.visible");
        cy.get("#qr_code").should("be.visible");
        // Exercise the return to the profile without enrolling the test account.
        cy.intercept("POST", registration + "/verification", {
            statusCode: 204,
        }).as("verifyApp");
        cy.get("#pin_code").should("have.value", "1").type("{enter}");
        cy.wait("@verifyApp");
        cy.location("search").should("contain", "borrowernumber=");
        cy.get("#enable-2FA").should("be.visible");
    });

    it("offers a new login when the session has ended", () => {
        cy.visit(profile);
        cy.intercept("POST", registration, { statusCode: 401 });
        cy.get("#enable-2FA").click();
        cy.get("#registration-login a").should("have.focus");
        cy.get("#use-email-2FA").should("be.disabled");
    });
});
