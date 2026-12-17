[% BLOCK registration_form %]
    <form
        id="registration-form"
        method="post"
        style="display: none;"
        data-next-page="[% IF TwoFA_setup %]/cgi-bin/koha/mainpage.pl[% ELSE %]/cgi-bin/koha/members/two_factor_auth.pl?borrowernumber=[% patron.borrowernumber | uri %][% END %]"
    >
        <div id="errors" class="alert alert-error" role="alert" style="display: none;"></div>
        <div id="registration-login" class="alert alert-warning" role="alert" style="display: none;"> Please <a href="/cgi-bin/koha/mainpage.pl?logout.x=1">log in again</a> before setting up two-factor authentication. </div>
        <p id="registration-progress" role="status"></p>
        [% SET email_registration_available = Koha.Preference('TwoFactorAuthenticationEmailFallback') && ( notice_email_address || patron.notice_email_address ) %]
        <div id="email-registration-info" class="alert alert-info" style="display: none;">
            <p>A code has been sent to your email address. Enter it below to enable two-factor authentication.</p>
            <p>At each login, select "Send the code by email" to request a code.</p>
        </div>
        <div class="alert alert-info authenticator-only">
            <p>We recommend cloud-based mobile authenticator apps such as Authy, Duo Mobile, and LastPass. They can restore access if you lose your hardware device.</p>
            <p>Can't scan the code?</p>
            <p>To add the entry manually, provide the following details to the application on your phone.</p>
            <p>Account: "<span id="issuer">[% issuer | html %]</span>: <span id="key_id">[% key_id | html %]</span>"</p>
            <p>Key: "<span id="key_secret">[% secret32 | html %]</span>"</p>
            <p>Time based: Yes</p>
        </div>

        <fieldset id="registration-pin" class="rows">
            <input type="hidden" id="secret32" />
            <ol>
                <li class="authenticator-only">
                    <label for="qr_code">QR code: </label>
                    <img id="qr_code" alt="QR code for the authenticator app" />
                </li>
                <li>
                    <label for="pin_code">PIN code: </label>
                    <input type="text" id="pin_code" required="required" autocomplete="one-time-code" inputmode="numeric" autocapitalize="off" />
                </li>
            </ol>
        </fieldset>
        <fieldset class="action">
            <input id="register-2FA" class="btn btn-primary" type="submit" value="Verify code" />
            [% IF email_registration_available %]
                <button id="use-email-2FA" class="btn btn-default" type="button">Use email instead of an app</button>
            [% END %]
            <button type="button" class="btn btn-default" id="use-app-2FA">Set up an authenticator app</button>
            [% IF TwoFA_setup %]
                <a class="cancel" href="/cgi-bin/koha/mainpage.pl?logout.x=1">Cancel</a>
            [% ELSE %]
                <a class="cancel" href="/cgi-bin/koha/members/two_factor_auth.pl?borrowernumber=[% patron.borrowernumber | uri %]">Cancel</a>
            [% END %]
        </fieldset>
    </form>
[% END %]
