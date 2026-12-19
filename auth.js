// Sidogiri Expo POS — Supabase authentication.
(() => {
  "use strict";

  const config = window.SIDOGIRI_SUPABASE || {};
  const $id = id => document.getElementById(id);
  const authScreen = $id("authScreen");
  const appShell = $id("appShell");
  const form = $id("authForm");
  const title = $id("authTitle");
  const description = $id("authDescription");
  const submit = $id("authSubmit");
  const notice = $id("authMessage");
  const switchButton = $id("authSwitch");
  const switchText = $id("authSwitchText");
  const nameField = $id("fullNameField");
  const usernameField = $id("usernameField");
  const nameInput = $id("authFullName");
  const usernameInput = $id("authUsername");
  const emailInput = $id("authEmail");
  const passwordInput = $id("authPassword");
  const logoutButton = $id("logoutBtn");
  let mode = "login";
  let db = null;

  function say(text, success = false) {
    notice.textContent = text;
    notice.classList.toggle("success", success);
  }

  function setMode(next) {
    mode = next;
    const signup = mode === "signup";
    title.textContent = signup ? "Daftar akun kasir" : "Masuk ke akun";
    description.textContent = signup
      ? "Isi data berikut untuk membuat akun kasir Sidogiri Expo."
      : "Silakan masuk untuk menggunakan sistem kasir Sidogiri Expo.";
    submit.textContent = signup ? "Buat akun kasir" : "Masuk";
    switchText.textContent = signup ? "Sudah punya akun?" : "Belum punya akun kasir?";
    switchButton.textContent = signup ? "Masuk di sini" : "Daftar kasir";
    nameField.hidden = !signup;
    usernameField.hidden = !signup;
    nameInput.required = signup;
    usernameInput.required = signup;
    passwordInput.autocomplete = signup ? "new-password" : "current-password";
    say("");
  }

  function showLogin() {
    window.SIDOGIRI_CURRENT_USER = null;
    appShell.hidden = true;
    authScreen.hidden = false;
  }

  function showApp(user, profile) {
    const fullName = profile.full_name || user.user_metadata?.full_name || user.email;
    window.SIDOGIRI_CURRENT_USER = {
      id: user.id,
      email: user.email,
      fullName,
      username: profile.username || "",
      role: profile.role || "cashier"
    };
    authScreen.hidden = true;
    appShell.hidden = false;
    $id("signedUser").textContent = fullName;
    const mini = document.querySelector(".profile-mini");
    if (mini) {
      mini.querySelector("b").textContent = fullName;
      mini.querySelector("small").textContent =
        profile.role === "admin" ? "Administrator" : "Kasir";
      mini.querySelector(".avatar").textContent = fullName.slice(0, 2).toUpperCase();
    }
  }

  async function getProfile(user) {
    const { data, error } = await db
      .from("profiles")
      .select("id, full_name, username, role, is_active")
      .eq("id", user.id)
      .single();

    if (error) throw error;
    if (!data || !data.is_active) {
      await db.auth.signOut();
      throw new Error("Akun belum aktif. Hubungi administrator Sidogiri Expo.");
    }
    return data;
  }

  async function init() {
    if (!window.supabase || !config.url || !config.anonKey ||
        config.url.startsWith("ISI_") || config.anonKey.startsWith("ISI_")) {
      showLogin();
      say("Isi URL dan anon/publishable key Supabase di config.js terlebih dahulu.");
      submit.disabled = true;
      return;
    }

    db = window.supabase.createClient(
  config.url.replace(/\/+$/, "").replace(/\/rest\/v1$/, ""),
  config.anonKey
);

    const { data, error } = await db.auth.getSession();
    if (error) {
      showLogin();
      say("Sesi login tidak dapat diperiksa. Muat ulang halaman.");
      return;
    }

    if (data.session?.user) {
      try {
        const profile = await getProfile(data.session.user);
        showApp(data.session.user, profile);
      } catch (err) {
        showLogin();
        say(err.message || "Profil akun tidak dapat dibaca.");
      }
    } else {
      showLogin();
    }

    db.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session?.user) showLogin();
    });
  }

  switchButton.addEventListener("click", () => {
    setMode(mode === "login" ? "signup" : "login");
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!db) return;

    submit.disabled = true;
    say(mode === "signup" ? "Membuat akun..." : "Memeriksa akun...");

    try {
      const email = emailInput.value.trim().toLowerCase();
      const password = passwordInput.value;

      if (mode === "signup") {
        const fullName = nameInput.value.trim();
        const username = usernameInput.value.trim().toLowerCase();

        if (!fullName || !username) throw new Error("Nama dan username wajib diisi.");
        if (!/^[a-z0-9._-]{3,24}$/.test(username)) {
          throw new Error("Username 3–24 karakter: huruf kecil, angka, titik, garis bawah, atau strip.");
        }
        if (password.length < 8) throw new Error("Password minimal 8 karakter.");

        const { data, error } = await db.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName, username } }
        });
        if (error) throw error;

        if (data.session && data.user) {
          const profile = await getProfile(data.user);
          showApp(data.user, profile);
        } else {
          setMode("login");
          say("Pendaftaran berhasil. Periksa email untuk konfirmasi, lalu masuk.", true);
        }
      } else {
        const { data, error } = await db.auth.signInWithPassword({ email, password });
        if (error) throw error;
        const profile = await getProfile(data.user);
        showApp(data.user, profile);
      }
    } catch (err) {
      say(err.message || "Terjadi kesalahan. Silakan coba lagi.");
    } finally {
      submit.disabled = false;
    }
  });

  logoutButton.addEventListener("click", async () => {
    if (!db) return;
    logoutButton.disabled = true;
    const { error } = await db.auth.signOut();
    logoutButton.disabled = false;
    if (error) say(error.message);
  });

  setMode("login");
  init();
})();
