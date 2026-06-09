(function () {
  const form = document.querySelector("[data-auth-form]");
  if (!form) return;

  const mode = form.dataset.authForm;
  const errorEl = document.querySelector("[data-auth-error]");

  function setError(message) {
    errorEl.textContent = message || "";
  }

  function saveSession(payload) {
    localStorage.setItem("stitch.token", payload.token);
    localStorage.setItem("stitch.user", JSON.stringify(payload.user));
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    setError("");

    const submit = form.querySelector("button[type='submit']");
    submit.disabled = true;
    submit.textContent = mode === "login" ? "Signing in..." : "Creating account...";

    const data = Object.fromEntries(new FormData(form).entries());
    const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/signup";

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        throw new Error("Backend API is not responding. Start the Node server and open the app from its port.");
      }
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Authentication failed.");
      saveSession(payload);
      window.location.href = "stitch_design_catalog/code.html";
    } catch (error) {
      setError(error.message);
    } finally {
      submit.disabled = false;
      submit.textContent = mode === "login" ? "Login" : "Create Account";
    }
  });
})();
