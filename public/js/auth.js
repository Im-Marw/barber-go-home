(function () {
  const { clearMessage, readProviderPhotoAsDataUrl, requestJson, showMessage, syncNavigation } = window.appShared;
  const registerPopupStorageKey = "marketplace.registerPopupDismissed";

  async function initLogin() {
    const form = document.getElementById("login-form");
    const twoFactorForm = document.getElementById("login-2fa-form");
    const twoFactorBackButton = document.getElementById("login-2fa-back");
    const loginDefaultHead = document.getElementById("login-default-head");
    const loginRegisterHint = document.getElementById("login-register-hint");
    const loginAuthCard = document.getElementById("login-auth-card");
    const googleLoginButton = document.getElementById("login-google-button");
    const twoFactorTrustDeviceInput = document.getElementById("login-2fa-trust-device");
    const twoFactorTokenInput = document.getElementById("login-2fa-token");
    const twoFactorDigitInputs = Array.from(document.querySelectorAll("[data-2fa-digit]"));
    const searchParams = new URLSearchParams(window.location.search);
    const nextUrl = searchParams.get("next") || "/profil";
    let isSubmittingTwoFactor = false;

    if (!form) {
      return;
    }

    const passwordResetMessage = window.sessionStorage.getItem("marketplace.passwordResetMessage");
    if (passwordResetMessage) {
      showMessage(passwordResetMessage, "success");
      window.sessionStorage.removeItem("marketplace.passwordResetMessage");
    }

    function syncTwoFactorToken() {
      if (!twoFactorTokenInput || !twoFactorDigitInputs.length) {
        return "";
      }

      const token = twoFactorDigitInputs
        .map((input) => String(input.value || "").replace(/\D/g, "").slice(0, 1))
        .join("");

      twoFactorTokenInput.value = token;
      return token;
    }

    function syncTwoFactorDigitVisualState() {
      twoFactorDigitInputs.forEach((input) => {
        input.classList.toggle("is-filled", Boolean(String(input.value || "").trim()));
      });
    }

    function fillTwoFactorDigits(value) {
      if (!twoFactorDigitInputs.length) {
        return;
      }

      const digits = String(value || "").replace(/\D/g, "").slice(0, 6).split("");
      twoFactorDigitInputs.forEach((input, index) => {
        input.value = digits[index] || "";
      });
      syncTwoFactorToken();
      syncTwoFactorDigitVisualState();
    }

    function showPasswordStep() {
      form.classList.remove("hidden");
      twoFactorForm?.classList.add("hidden");
      loginDefaultHead?.classList.remove("hidden");
      loginRegisterHint?.classList.remove("hidden");
      loginAuthCard?.classList.remove("is-two-factor-step");
      document.body.classList.remove("two-factor-stage");
      if (twoFactorTrustDeviceInput) {
        twoFactorTrustDeviceInput.checked = false;
      }
      isSubmittingTwoFactor = false;
      fillTwoFactorDigits("");
    }

    function showTwoFactorStep() {
      form.classList.add("hidden");
      twoFactorForm?.classList.remove("hidden");
      loginDefaultHead?.classList.add("hidden");
      loginRegisterHint?.classList.add("hidden");
      loginAuthCard?.classList.add("is-two-factor-step");
      document.body.classList.add("two-factor-stage");
      twoFactorDigitInputs[0]?.focus();
    }

    if (twoFactorDigitInputs.length) {
      twoFactorDigitInputs.forEach((input, index) => {
        input.addEventListener("input", (event) => {
          const raw = String(event.target.value || "");
          const digits = raw.replace(/\D/g, "");

          if (!digits) {
            input.value = "";
            syncTwoFactorToken();
            syncTwoFactorDigitVisualState();
            return;
          }

          if (digits.length > 1) {
            fillTwoFactorDigits(digits);
            const nextFilledIndex = Math.min(5, digits.length - 1);
            twoFactorDigitInputs[nextFilledIndex]?.focus();
            return;
          }

          input.value = digits;
          syncTwoFactorToken();
          syncTwoFactorDigitVisualState();

          if (index < twoFactorDigitInputs.length - 1) {
            twoFactorDigitInputs[index + 1]?.focus();
          }

          if (syncTwoFactorToken().length === 6 && !isSubmittingTwoFactor && !twoFactorForm?.classList.contains("hidden")) {
            isSubmittingTwoFactor = true;
            window.setTimeout(() => {
              twoFactorForm?.requestSubmit();
            }, 60);
          }
        });

        input.addEventListener("keydown", (event) => {
          if (event.key === "Backspace" && !input.value && index > 0) {
            twoFactorDigitInputs[index - 1]?.focus();
          }

          if (event.key === "ArrowLeft" && index > 0) {
            event.preventDefault();
            twoFactorDigitInputs[index - 1]?.focus();
          }

          if (event.key === "ArrowRight" && index < twoFactorDigitInputs.length - 1) {
            event.preventDefault();
            twoFactorDigitInputs[index + 1]?.focus();
          }
        });

        input.addEventListener("focus", () => {
          twoFactorDigitInputs.forEach((field) => field.classList.remove("is-active"));
          input.classList.add("is-active");
        });

        input.addEventListener("blur", () => {
          input.classList.remove("is-active");
        });

        input.addEventListener("paste", (event) => {
          const pastedText = event.clipboardData?.getData("text") || "";
          if (!pastedText) {
            return;
          }

          event.preventDefault();
          fillTwoFactorDigits(pastedText);
          const pastedDigitsLength = Math.min(6, pastedText.replace(/\D/g, "").length);
          const focusIndex = pastedDigitsLength > 0 ? Math.min(5, pastedDigitsLength - 1) : index;
          twoFactorDigitInputs[focusIndex]?.focus();
        });
      });

      syncTwoFactorDigitVisualState();
    }

    if (googleLoginButton) {
      const googleHref = new URL(googleLoginButton.getAttribute("href") || "/api/auth/google/start", window.location.origin);
      googleHref.searchParams.set("next", nextUrl);
      googleLoginButton.setAttribute("href", googleHref.pathname + googleHref.search);
    }

    const googleAuthStatus = searchParams.get("googleAuth");
    const oauthMessage = searchParams.get("message");
    const authStep = searchParams.get("authStep");

    if (googleAuthStatus === "error" && oauthMessage) {
      showMessage(oauthMessage);
    }

    if (googleAuthStatus === "pending" || authStep === "2fa") {
      clearMessage();
      showTwoFactorStep();
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearMessage();
      const submitButton = form.querySelector("button[type='submit']");
      const previousText = submitButton?.textContent || "";

      if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = "Přihlašuji...";
      }

      const formData = new FormData(form);
      const payload = Object.fromEntries(formData.entries());

      try {
        const data = await requestJson("/api/login", {
          method: "POST",
          body: JSON.stringify(payload)
        });

        if (data.requiresTwoFactor) {
          clearMessage();
          showTwoFactorStep();
          return;
        }

        window.location.href = data.requiresEmailVerification ? "/verify-email" : nextUrl;
      } catch (error) {
        showMessage(error.message);
      } finally {
        if (submitButton) {
          submitButton.disabled = false;
          submitButton.textContent = previousText;
        }
      }
    });

    if (twoFactorForm) {
      twoFactorForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearMessage();
        if (isSubmittingTwoFactor && twoFactorForm.querySelector("button[type='submit']")?.disabled) {
          return;
        }

        const token = syncTwoFactorToken();

        if (!/^\d{6}$/.test(token)) {
          isSubmittingTwoFactor = false;
          showMessage("Zadej prosím celý 6místný kód.");
          twoFactorDigitInputs.find((input) => !input.value)?.focus();
          return;
        }

        isSubmittingTwoFactor = true;
        const submitButton = twoFactorForm.querySelector("button[type='submit']");
        const previousText = submitButton?.textContent || "";

        if (submitButton) {
          submitButton.disabled = true;
          submitButton.textContent = "Ověřuji...";
        }

        const formData = new FormData(twoFactorForm);
        const payload = Object.fromEntries(formData.entries());

        try {
          const data = await requestJson("/api/2fa/login-verify", {
            method: "POST",
            body: JSON.stringify(payload)
          });

          window.location.href = data.requiresEmailVerification ? "/verify-email" : nextUrl;
        } catch (error) {
          showMessage(error.message);
        } finally {
          isSubmittingTwoFactor = false;
          if (submitButton) {
            submitButton.disabled = false;
            submitButton.textContent = previousText;
          }
        }
      });
    }

    if (twoFactorBackButton) {
      twoFactorBackButton.addEventListener("click", () => {
        clearMessage();
        showPasswordStep();
      });
    }
  }

  async function initRegister() {
    const form = document.getElementById("register-form");
    const roleSelect = document.getElementById("role");
    const providerFields = document.getElementById("provider-register-fields");
    const passwordInput = document.getElementById("password");
    const passwordToggle = document.getElementById("register-password-toggle");

    if (!form) {
      return;
    }

    if (passwordInput && passwordToggle) {
      passwordToggle.addEventListener("click", () => {
        const isHidden = passwordInput.type === "password";
        passwordInput.type = isHidden ? "text" : "password";
        passwordToggle.setAttribute("aria-label", isHidden ? "Skrýt heslo" : "Zobrazit nebo skrýt heslo");
      });
    }

    function syncRoleFields() {
      if (!roleSelect || !providerFields) {
        return;
      }

      providerFields.classList.toggle("hidden", roleSelect.value !== "nabizejici");
    }

    syncRoleFields();

    if (roleSelect) {
      roleSelect.addEventListener("change", syncRoleFields);
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearMessage();
      const submitButton = form.querySelector("button[type='submit']");
      const previousText = submitButton?.textContent || "";

      if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = "Vytvářím účet...";
      }

      const formData = new FormData(form);
      const payload = Object.fromEntries(formData.entries());
      const photoFile = formData.get("profilePhoto");

      delete payload.profilePhoto;

      try {
        if (payload.role === "nabizejici" && photoFile instanceof File && photoFile.size > 0) {
          payload.profilePhotoDataUrl = await readProviderPhotoAsDataUrl(photoFile);
        }

        const data = await requestJson("/api/register", {
          method: "POST",
          body: JSON.stringify(payload)
        });

        if (data.requiresEmailVerification) {
          window.sessionStorage.setItem("marketplace.verifyEmailMessage", data.message || "");
          window.location.href = "/verify-email";
        } else {
          window.location.href = "/profil";
        }
      } catch (error) {
        showMessage(error.message);
      } finally {
        if (submitButton) {
          submitButton.disabled = false;
          submitButton.textContent = previousText;
        }
      }
    });
  }

  function initRegisterPopup() {
    const popup = document.getElementById("register-popup");
    const trigger = document.getElementById("register-help-trigger");
    const closeButton = document.getElementById("register-popup-close");
    const confirmButton = document.getElementById("register-popup-confirm");

    if (!popup) {
      return;
    }

    function openPopup() {
      popup.classList.remove("hidden");
      popup.setAttribute("aria-hidden", "false");
      document.body.classList.add("has-register-popup");
    }

    function closePopup(rememberChoice = false) {
      popup.classList.add("hidden");
      popup.setAttribute("aria-hidden", "true");
      document.body.classList.remove("has-register-popup");

      if (rememberChoice) {
        window.localStorage.setItem(registerPopupStorageKey, "1");
      }
    }

    if (trigger) {
      trigger.addEventListener("click", () => openPopup());
    }

    [closeButton, confirmButton].forEach((button) => {
      if (button) {
        button.addEventListener("click", () => closePopup(true));
      }
    });

    popup.addEventListener("click", (event) => {
      if (event.target.hasAttribute("data-register-popup-close")) {
        closePopup(true);
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !popup.classList.contains("hidden")) {
        closePopup(true);
      }
    });

    if (document.body.dataset.page === "register" && window.localStorage.getItem(registerPopupStorageKey) !== "1") {
      window.setTimeout(() => openPopup(), 240);
    }
  }

  async function initVerifyEmail() {
    const form = document.getElementById("verify-email-form");
    const resendButton = document.getElementById("resend-verification-code");
    const logoutButton = document.getElementById("verify-email-logout");
    const copy = document.getElementById("verify-email-copy");

    if (!form) {
      return;
    }

    try {
      const data = await requestJson("/api/me");

      if (data.user?.emailVerified) {
        window.location.href = "/profil";
        return;
      }

      if (copy) {
        copy.textContent = `Na ${data.user.email} jsme poslali ověřovací kód. Dokud ho nezadáš, účet zůstane uzamčený.`;
      }
    } catch (error) {
      window.location.href = "/login?next=/verify-email";
      return;
    }

    const savedMessage = window.sessionStorage.getItem("marketplace.verifyEmailMessage");
    if (savedMessage) {
      showMessage(savedMessage, "success");
      window.sessionStorage.removeItem("marketplace.verifyEmailMessage");
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearMessage();
      const submitButton = form.querySelector("button[type='submit']");
      const previousText = submitButton?.textContent || "";

      if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = "Ověřuji...";
      }

      const formData = new FormData(form);
      const payload = Object.fromEntries(formData.entries());

      try {
        await requestJson("/api/verify-email", {
          method: "POST",
          body: JSON.stringify(payload)
        });

        window.location.href = "/profil";
      } catch (error) {
        showMessage(error.message);
      } finally {
        if (submitButton) {
          submitButton.disabled = false;
          submitButton.textContent = previousText;
        }
      }
    });

    if (resendButton) {
      resendButton.addEventListener("click", async () => {
        clearMessage();
        const previousText = resendButton.textContent;
        resendButton.disabled = true;
        resendButton.textContent = "Posílám...";

        try {
          const data = await requestJson("/api/resend-verification-code", {
            method: "POST"
          });
          showMessage(data.message, "success");
        } catch (error) {
          showMessage(error.message);
        } finally {
          resendButton.disabled = false;
          resendButton.textContent = previousText;
        }
      });
    }

    if (logoutButton) {
      logoutButton.addEventListener("click", async () => {
        try {
          await requestJson("/api/logout", { method: "POST" });
          window.location.href = "/";
        } catch (error) {
          showMessage(error.message);
        }
      });
    }
  }

  async function initForgotPassword() {
    const form = document.getElementById("forgot-password-form");

    if (!form) {
      return;
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearMessage();
      const submitButton = form.querySelector("button[type='submit']");
      const previousText = submitButton?.textContent || "";

      if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = "Posílám...";
      }

      const formData = new FormData(form);
      const payload = Object.fromEntries(formData.entries());

      try {
        const data = await requestJson("/api/password-reset/request", {
          method: "POST",
          body: JSON.stringify(payload)
        });

        showMessage(data.message, "success");

        if (data.devResetUrl) {
          showMessage(`${data.message} Vývojový odkaz: ${data.devResetUrl}`, "success");
        }
      } catch (error) {
        showMessage(error.message);
      } finally {
        if (submitButton) {
          submitButton.disabled = false;
          submitButton.textContent = previousText;
        }
      }
    });
  }

  async function initResetPassword() {
    const passwordForm = document.getElementById("reset-password-form");
    const twoFactorForm = document.getElementById("reset-password-2fa-form");
    const copy = document.getElementById("reset-password-copy");

    if (!passwordForm) {
      return;
    }

    const token = new URLSearchParams(window.location.search).get("token") || "";

    if (!token) {
      showMessage("Reset odkaz chybí.");
      return;
    }

    function showPasswordResetForm() {
      passwordForm.classList.remove("hidden");
      twoFactorForm?.classList.add("hidden");
    }

    function showTwoFactorResetForm() {
      twoFactorForm?.classList.remove("hidden");
      passwordForm.classList.add("hidden");
    }

    try {
      const data = await requestJson("/api/password-reset/inspect", {
        method: "POST",
        body: JSON.stringify({ token })
      });

      if (copy) {
        copy.textContent = data.requiresTwoFactor
          ? `Reset hesla pro ${data.email}. Nejprve ověř kód z autentikátoru.`
          : `Reset hesla pro ${data.email}. Zadej nové heslo.`;
      }

      if (data.requiresTwoFactor && !data.twoFactorVerified) {
        showTwoFactorResetForm();
      } else {
        showPasswordResetForm();
      }
    } catch (error) {
      showMessage(error.message);
      return;
    }

    twoFactorForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearMessage();
      const submitButton = twoFactorForm.querySelector("button[type='submit']");
      const previousText = submitButton?.textContent || "";

      if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = "Ověřuji...";
      }

      const formData = new FormData(twoFactorForm);
      const payload = Object.fromEntries(formData.entries());

      try {
        await requestJson("/api/password-reset/verify-2fa", {
          method: "POST",
          body: JSON.stringify({
            token,
            code: payload.code
          })
        });

        showMessage("2FA ověření proběhlo. Teď můžeš změnit heslo.", "success");
        showPasswordResetForm();
      } catch (error) {
        showMessage(error.message);
      } finally {
        if (submitButton) {
          submitButton.disabled = false;
          submitButton.textContent = previousText;
        }
      }
    });

    passwordForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearMessage();
      const submitButton = passwordForm.querySelector("button[type='submit']");
      const previousText = submitButton?.textContent || "";
      const passwordInput = passwordForm.querySelector("#reset-password");
      const confirmInput = passwordForm.querySelector("#reset-password-confirm");

      if (passwordInput?.value !== confirmInput?.value) {
        showMessage("Hesla se musí shodovat.");
        return;
      }

      if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = "Ukládám...";
      }

      try {
        await requestJson("/api/password-reset/complete", {
          method: "POST",
          body: JSON.stringify({
            token,
            password: passwordInput?.value || ""
          })
        });

        window.sessionStorage.setItem("marketplace.passwordResetMessage", "Heslo bylo změněné. Teď se můžeš přihlásit.");
        window.location.href = "/login";
      } catch (error) {
        if (error.message.includes("Nejdřív ověř")) {
          showTwoFactorResetForm();
        }
        showMessage(error.message);
      } finally {
        if (submitButton) {
          submitButton.disabled = false;
          submitButton.textContent = previousText;
        }
      }
    });
  }

  async function init() {
    await syncNavigation();
    await initLogin();
    await initRegister();
    await initVerifyEmail();
    await initForgotPassword();
    await initResetPassword();
    initRegisterPopup();
  }

  init();
})();
