/**
 * Firebase Bridge for AquaPure Mobile App
 * Connects Firebase Auth, Firestore (real-time onSnapshot), and FCM Push Alerts.
 * Falls back cleanly to LocalStorage Demo Mode until Firebase Web Config is provided.
 */
(function () {
  const LS_FB_CFG = "aquapure_firebase_config";
  const LS_DEMO_USER = "aquapure_demo_user";
  const LS_DEMO_ORDERS = "aquapure_demo_orders";
  const LS_DEMO_SERVICES = "aquapure_demo_services";
  const LS_DEMO_NOTIFS = "aquapure_demo_notifs";

  let app = null;
  let auth = null;
  let db = null;
  let messaging = null;
  let isFirebaseLive = false;
  let unsubUser = null;
  let unsubOrders = null;
  let unsubServices = null;
  let unsubNotifs = null;

  function resolveFirebaseConfig() {
    const serverCfg = window.__INITIAL_CONFIG__?.firebase;
    if (serverCfg && serverCfg.apiKey && serverCfg.projectId) {
      return serverCfg;
    }
    try {
      const saved = localStorage.getItem(LS_FB_CFG);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.apiKey && parsed.projectId) return parsed;
      }
    } catch (_) {}
    return null;
  }

  function genRefCode(name) {
    const clean = (name || "AQUA").replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 4) || "AQUA";
    const rand = Math.floor(1000 + Math.random() * 9000);
    return `${clean}-${rand}`;
  }

  function init(callbacks) {
    const cfg = resolveFirebaseConfig();
    if (!cfg || typeof firebase === "undefined") {
      isFirebaseLive = false;
      callbacks.onModeChange(false, "Local Demo Mode — Add Firebase keys in .env or Profile for live sync");
      const demoUser = JSON.parse(localStorage.getItem(LS_DEMO_USER) || "null");
      callbacks.onUserChange(demoUser);
      callbacks.onOrdersChange(JSON.parse(localStorage.getItem(LS_DEMO_ORDERS) || "[]"));
      callbacks.onServicesChange(JSON.parse(localStorage.getItem(LS_DEMO_SERVICES) || "[]"));
      callbacks.onNotifsChange(JSON.parse(localStorage.getItem(LS_DEMO_NOTIFS) || "[]"));
      return;
    }

    try {
      app = firebase.apps.length ? firebase.app() : firebase.initializeApp(cfg);
      auth = firebase.auth();
      db = firebase.firestore();
      isFirebaseLive = true;
      callbacks.onModeChange(true, `Live Firebase Sync · ${cfg.projectId}`);

      if (firebase.messaging && firebase.messaging.isSupported()) {
        try {
          messaging = firebase.messaging();
          messaging.onMessage((payload) => {
            const title = payload.notification?.title || "AquaPure Alert";
            const body = payload.notification?.body || "Status updated";
            callbacks.onPushMessage(`${title}: ${body}`);
          });
        } catch (_) {}
      }

      auth.onAuthStateChanged(async (fbUser) => {
        if (unsubUser) unsubUser();
        if (unsubOrders) unsubOrders();
        if (unsubServices) unsubServices();
        if (unsubNotifs) unsubNotifs();

        if (!fbUser) {
          callbacks.onUserChange(null);
          callbacks.onOrdersChange([]);
          callbacks.onServicesChange([]);
          callbacks.onNotifsChange([]);
          return;
        }

        const userRef = db.collection("users").doc(fbUser.uid);
        unsubUser = userRef.onSnapshot((snap) => {
          const data = snap.exists
            ? { uid: fbUser.uid, ...snap.data() }
            : {
                uid: fbUser.uid,
                name: fbUser.displayName || fbUser.email.split("@")[0],
                email: fbUser.email,
                role: "customer",
                dealerStatus: "approved",
                referralCode: genRefCode(fbUser.email),
              };
          callbacks.onUserChange(data);
        });

        unsubOrders = db
          .collection("orders")
          .where("userId", "==", fbUser.uid)
          .onSnapshot((snap) => {
            const list = snap.docs
              .map((d) => ({ id: d.id, ...d.data() }))
              .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
            callbacks.onOrdersChange(list);
          });

        unsubServices = db
          .collection("service_bookings")
          .where("userId", "==", fbUser.uid)
          .onSnapshot((snap) => {
            const list = snap.docs
              .map((d) => ({ id: d.id, ...d.data() }))
              .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
            callbacks.onServicesChange(list);
          });

        unsubNotifs = db
          .collection("notifications")
          .where("userId", "==", fbUser.uid)
          .onSnapshot((snap) => {
            const list = snap.docs
              .map((d) => ({ id: d.id, ...d.data() }))
              .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
            callbacks.onNotifsChange(list);
          });
      });
    } catch (err) {
      isFirebaseLive = false;
      callbacks.onModeChange(false, `Firebase init failed (${err.message}); using Local Demo Mode`);
    }
  }

  async function signUp({ name, email, password, phone, role, companyName, city }) {
    const refCode = genRefCode(name);
    const dealerStatus = role === "dealer" ? "pending" : "approved";

    if (!isFirebaseLive) {
      const user = {
        uid: "demo_" + Date.now(),
        name,
        email,
        phone,
        role,
        dealerStatus,
        companyName: companyName || "",
        city: city || "",
        referralCode: refCode,
      };
      localStorage.setItem(LS_DEMO_USER, JSON.stringify(user));
      return user;
    }

    const cred = await auth.createUserWithEmailAndPassword(email, password);
    await cred.user.updateProfile({ displayName: name });
    const profile = {
      name,
      email,
      phone,
      role,
      dealerStatus,
      companyName: companyName || "",
      city: city || "",
      referralCode: refCode,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      createdAtMs: Date.now(),
    };
    await db.collection("users").doc(cred.user.uid).set(profile);
    await addNotification(
      cred.user.uid,
      role === "dealer" ? "Dealer Application Submitted" : "Welcome to AquaPure",
      role === "dealer"
        ? "Your wholesale dealer account is pending Admin approval."
        : "Your account is ready! Use code AQUA250 for ₹250 off your first order."
    );
    return { uid: cred.user.uid, ...profile };
  }

  async function signIn({ email, password, requestedRole }) {
    if (!isFirebaseLive) {
      const user = {
        uid: "demo_" + (requestedRole || "customer"),
        name: requestedRole === "dealer" ? "Demo Dealer Enterprise" : email.split("@")[0],
        email,
        phone: "+91 9876543210",
        role: requestedRole || "customer",
        dealerStatus: "approved",
        referralCode: genRefCode(email),
      };
      localStorage.setItem(LS_DEMO_USER, JSON.stringify(user));
      return user;
    }
    const cred = await auth.signInWithEmailAndPassword(email, password);
    return cred.user;
  }

  async function signOut() {
    if (!isFirebaseLive) {
      localStorage.removeItem(LS_DEMO_USER);
      return;
    }
    await auth.signOut();
  }

  async function addNotification(userId, title, body) {
    const item = {
      userId,
      title,
      body,
      read: false,
      createdAtMs: Date.now(),
      createdAtLabel: new Date().toLocaleString(),
    };
    if (!isFirebaseLive) {
      const list = JSON.parse(localStorage.getItem(LS_DEMO_NOTIFS) || "[]");
      list.unshift({ id: "n_" + Date.now(), ...item });
      localStorage.setItem(LS_DEMO_NOTIFS, JSON.stringify(list));
      return list;
    }
    item.createdAt = firebase.firestore.FieldValue.serverTimestamp();
    await db.collection("notifications").add(item);
  }

  async function createOrder(order) {
    const record = {
      ...order,
      createdAtMs: Date.now(),
      createdAtLabel: new Date().toLocaleString(),
    };
    if (!isFirebaseLive) {
      const list = JSON.parse(localStorage.getItem(LS_DEMO_ORDERS) || "[]");
      const saved = { id: record.orderNumber, ...record };
      list.unshift(saved);
      localStorage.setItem(LS_DEMO_ORDERS, JSON.stringify(list));
      await addNotification(
        record.userId || "guest",
        `Order ${record.orderNumber} Placed`,
        `Total ₹${record.total} confirmed via ${record.paymentMode}.`
      );
      return saved;
    }
    record.createdAt = firebase.firestore.FieldValue.serverTimestamp();
    const docRef = await db.collection("orders").add(record);
    if (record.userId && !record.userId.startsWith("guest_")) {
      await addNotification(
        record.userId,
        `Order ${record.orderNumber} Placed`,
        `Your order of ₹${record.total} is confirmed and visible in Admin Panel.`
      );
    }
    return { id: docRef.id, ...record };
  }

  async function createServiceBooking(booking) {
    const record = {
      ...booking,
      status: "Open",
      createdAtMs: Date.now(),
      createdAtLabel: new Date().toLocaleString(),
    };
    if (!isFirebaseLive) {
      const list = JSON.parse(localStorage.getItem(LS_DEMO_SERVICES) || "[]");
      const saved = { id: record.ticketNumber, ...record };
      list.unshift(saved);
      localStorage.setItem(LS_DEMO_SERVICES, JSON.stringify(list));
      await addNotification(
        record.userId || "guest",
        `Service Ticket ${record.ticketNumber}`,
        `${record.serviceType} scheduled for ${record.preferredDate}.`
      );
      return saved;
    }
    record.createdAt = firebase.firestore.FieldValue.serverTimestamp();
    const docRef = await db.collection("service_bookings").add(record);
    if (record.userId && !record.userId.startsWith("guest_")) {
      await addNotification(
        record.userId,
        `Service Ticket ${record.ticketNumber}`,
        `${record.serviceType} booked for ${record.preferredDate}.`
      );
    }
    return { id: docRef.id, ...record };
  }

  async function enablePushAlerts(userId) {
    if (!("Notification" in window)) {
      return { ok: false, message: "Browser does not support notifications." };
    }
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      return { ok: false, message: "Notification permission denied." };
    }
    let token = null;
    if (isFirebaseLive && messaging) {
      try {
        const reg = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
        const vapidKey = window.__INITIAL_CONFIG__?.vapidKey || undefined;
        token = await messaging.getToken({ vapidKey, serviceWorkerRegistration: reg });
        if (token && userId && !userId.startsWith("guest_")) {
          await db.collection("users").doc(userId).set({ fcmToken: token }, { merge: true });
        }
      } catch (e) {
        return { ok: true, message: "Browser notifications enabled (FCM token optional without VAPID key)." };
      }
    }
    return { ok: true, token, message: token ? "FCM Push Alerts active!" : "Browser Push Alerts active!" };
  }

  function saveConfigJson(jsonText) {
    const parsed = JSON.parse(jsonText);
    if (!parsed.apiKey || !parsed.projectId) {
      throw new Error("Config must include apiKey and projectId.");
    }
    localStorage.setItem(LS_FB_CFG, JSON.stringify(parsed));
  }

  function clearConfigJson() {
    localStorage.removeItem(LS_FB_CFG);
  }

  window.FirebaseBridge = {
    init,
    signUp,
    signIn,
    signOut,
    createOrder,
    createServiceBooking,
    enablePushAlerts,
    saveConfigJson,
    clearConfigJson,
    isLive: () => isFirebaseLive,
  };
})();
