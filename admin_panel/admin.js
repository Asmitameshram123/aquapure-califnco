/**
 * AquaPure Real-Time Admin Panel Controller
 * Connects directly to Firebase Firestore via onSnapshot() so Mobile App orders,
 * dealer registrations, and service bookings appear automatically in real time.
 */
(function () {
  const LS_ADMIN_FB = "aquapure_admin_firebase_config";
  const LS_THEME = "aquapure_admin_theme";

  let db = null;
  let isLive = false;
  let orders = [];
  let dealers = [];
  let services = [];

  const $ = (id) => document.getElementById(id);

  function toast(msg) {
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    $("toastArea").appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  function formatINR(n) {
    return "₹" + Number(n || 0).toLocaleString("en-IN");
  }

  function resolveConfig() {
    const fileCfg = window.ADMIN_FIREBASE_CONFIG;
    if (fileCfg && fileCfg.apiKey && fileCfg.projectId) return fileCfg;
    try {
      const saved = JSON.parse(localStorage.getItem(LS_ADMIN_FB) || "null");
      if (saved && saved.apiKey && saved.projectId) return saved;
    } catch (_) {}
    return null;
  }

  function initFirebase() {
    const cfg = resolveConfig();
    if (!cfg || typeof firebase === "undefined") {
      isLive = false;
      $("syncStatusPill").classList.remove("live");
      $("syncStatusText").textContent = "Sample Preview — Click Connect Firebase";
      loadSampleData();
      return;
    }

    try {
      if (!firebase.apps.length) firebase.initializeApp(cfg);
      db = firebase.firestore();
      isLive = true;
      $("syncStatusPill").classList.add("live");
      $("syncStatusText").textContent = `Live Firestore · ${cfg.projectId}`;

      // Real-time Orders listener
      db.collection("orders").onSnapshot((snap) => {
        orders = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        renderAll();
      });

      // Real-time Dealers listener
      db.collection("users")
        .where("role", "==", "dealer")
        .onSnapshot((snap) => {
          dealers = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
          renderAll();
        });

      // Real-time Service Desk listener
      db.collection("service_bookings").onSnapshot((snap) => {
        services = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        renderAll();
      });
    } catch (err) {
      toast("Firebase init error: " + err.message);
      loadSampleData();
    }
  }

  function loadSampleData() {
    orders = [
      {
        id: "demo-1",
        orderNumber: "AQ-842190",
        customerName: "Aarav Sharma",
        customerPhone: "+91 9876543210",
        role: "customer",
        items: [{ name: "AquaPure Royale RO+UV+UF+TDS 12L", qty: 1 }],
        total: 13490,
        paymentId: "pay_test_demo001",
        paymentMode: "Razorpay Test",
        address: "Andheri West, Mumbai, Maharashtra",
        lat: 19.136,
        lng: 72.829,
        status: "Placed",
        createdAtLabel: "Sample Preview",
      },
      {
        id: "demo-2",
        orderNumber: "AQ-842195",
        customerName: "HydroTech Distributors",
        customerPhone: "+91 9820011223",
        role: "dealer",
        items: [{ name: "AquaPure KemFlo 75 GPD RO Booster Pump", qty: 10 }],
        total: 9800,
        paymentId: "pay_test_demo002",
        paymentMode: "Razorpay Test",
        address: "Kothrud Industrial Estate, Pune",
        lat: 18.507,
        lng: 73.807,
        status: "Confirmed",
        createdAtLabel: "Sample Preview",
      },
    ];
    dealers = [
      {
        id: "dealer-sample-1",
        name: "Rohan Verma",
        companyName: "PureFlow Enterprises",
        email: "rohan@pureflow.in",
        phone: "+91 9811122334",
        city: "Pune · GST 27AABCP1234F1Z5",
        dealerStatus: "pending",
      },
    ];
    services = [
      {
        id: "srv-sample-1",
        ticketNumber: "SRV-55102",
        customerName: "Neha Kapoor",
        customerPhone: "+91 9988776655",
        serviceType: "Filter & Membrane Replacement",
        productModel: "AquaPure CopperMax Alkaline RO 10L",
        preferredDate: "2026-12-03",
        timeSlot: "10:00 AM - 12:00 PM",
        address: "Indiranagar, Bengaluru",
        technician: "Unassigned",
        status: "Open",
      },
    ];
    renderAll();
  }

  function renderKPIs() {
    const revenue = orders.filter((o) => o.status !== "Cancelled").reduce((s, o) => s + Number(o.total || 0), 0);
    const newlyPlaced = orders.filter((o) => o.status === "Placed").length;
    const pendingDealers = dealers.filter((d) => (d.dealerStatus || "pending") === "pending").length;
    const approvedDealers = dealers.filter((d) => d.dealerStatus === "approved").length;
    const openTickets = services.filter((s) => s.status !== "Completed").length;

    $("kpiRevenue").textContent = formatINR(revenue);
    $("kpiOrders").textContent = orders.length;
    $("kpiOrdersSub").textContent = `${orders.filter((o) => o.role === "dealer").length} dealer bulk orders`;
    $("kpiPendingOrders").textContent = `${newlyPlaced} newly placed`;
    $("kpiPendingDealers").textContent = pendingDealers;
    $("kpiApprovedDealers").textContent = `${approvedDealers} approved dealers`;
    $("kpiOpenTickets").textContent = openTickets;
    $("kpiTotalTickets").textContent = `${services.length} total requests`;
  }

  function renderOrders() {
    const q = $("orderSearch").value.trim().toLowerCase();
    const filter = $("orderStatusFilter").value;
    const rows = orders.filter((o) => {
      if (filter !== "all" && o.status !== filter) return false;
      if (!q) return true;
      return (
        (o.orderNumber || o.id).toLowerCase().includes(q) ||
        (o.customerName || "").toLowerCase().includes(q) ||
        (o.address || "").toLowerCase().includes(q)
      );
    });

    const tbody = $("ordersTableBody");
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="6" class="small-muted">No matching orders found.</td></tr>`;
      return;
    }

    tbody.innerHTML = rows
      .map((o) => {
        const itemsText = (o.items || []).map((i) => `${i.qty}× ${i.name}`).join("<br/>");
        const mapUrl =
          o.lat && o.lng ? `https://www.openstreetmap.org/?mlat=${o.lat}&mlon=${o.lng}#map=15/${o.lat}/${o.lng}` : "";
        const statuses = ["Placed", "Confirmed", "Out for Delivery", "Delivered", "Cancelled"];
        const options = statuses
          .map((s) => `<option value="${s}" ${o.status === s ? "selected" : ""}>${s}</option>`)
          .join("");
        return `
          <tr>
            <td><strong>${o.orderNumber || o.id}</strong><div class="small-muted">${o.createdAtLabel || ""}</div></td>
            <td>
              <strong>${o.customerName || "Guest"}</strong>
              <div><span class="badge ${o.role === "dealer" ? "dealer" : ""}">${o.role || "customer"}</span></div>
              <div class="small-muted">${o.customerPhone || ""}</div>
            </td>
            <td>${itemsText}</td>
            <td><strong>${formatINR(o.total)}</strong><div class="small-muted">${o.paymentId || ""}</div></td>
            <td>
              <div>${o.address || ""}</div>
              ${mapUrl ? `<a class="link" href="${mapUrl}" target="_blank">View OSM Pin ↗</a>` : ""}
            </td>
            <td>
              <select onchange="updateOrderStatus('${o.id}', this.value)">${options}</select>
            </td>
          </tr>`;
      })
      .join("");
  }

  function renderDealers() {
    const grid = $("dealersGrid");
    if (!dealers.length) {
      grid.innerHTML = `<p class="small-muted">No dealer registrations yet. Sign up as a Dealer in the Mobile App to test approvals.</p>`;
      return;
    }
    grid.innerHTML = dealers
      .map((d) => {
        const st = d.dealerStatus || "pending";
        return `
        <div class="dealer-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong>${d.companyName || d.name}</strong>
            <span class="badge ${st}">${st}</span>
          </div>
          <div class="small-muted">Contact: ${d.name} · ${d.phone || "No phone"}</div>
          <div class="small-muted">Email: ${d.email}</div>
          <div class="small-muted">Location/GST: ${d.city || "Not provided"}</div>
          <div class="dealer-actions">
            <button class="btn-approve" onclick="setDealerStatus('${d.id}', 'approved')">Approve</button>
            <button class="btn-reject" onclick="setDealerStatus('${d.id}', 'rejected')">Reject</button>
          </div>
        </div>`;
      })
      .join("");
  }

  function renderServices() {
    const filter = $("serviceStatusFilter").value;
    const rows = services.filter((s) => filter === "all" || s.status === filter);
    const tbody = $("serviceTableBody");
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="6" class="small-muted">No service bookings yet.</td></tr>`;
      return;
    }
    const statuses = ["Open", "Scheduled", "In Progress", "Completed"];
    tbody.innerHTML = rows
      .map((s) => {
        const options = statuses
          .map((st) => `<option value="${st}" ${s.status === st ? "selected" : ""}>${st}</option>`)
          .join("");
        return `
        <tr>
          <td><strong>${s.ticketNumber || s.id}</strong><div class="small-muted">${s.createdAtLabel || ""}</div></td>
          <td><strong>${s.customerName}</strong><div class="small-muted">${s.customerPhone}</div></td>
          <td><strong>${s.serviceType}</strong><div class="small-muted">${s.productModel}</div><div class="small-muted">${s.notes || ""}</div></td>
          <td>${s.preferredDate}<div class="small-muted">${s.timeSlot}</div><div class="small-muted">${s.address}</div></td>
          <td>
            <input type="text" value="${s.technician || ""}" placeholder="Assign tech..."
              onchange="assignTechnician('${s.id}', this.value)" style="width:140px;" />
          </td>
          <td><select onchange="updateServiceStatus('${s.id}', this.value)">${options}</select></td>
        </tr>`;
      })
      .join("");
  }

  function renderAll() {
    renderKPIs();
    renderOrders();
    renderDealers();
    renderServices();
  }

  // ==================== MUTATIONS ====================
  window.updateOrderStatus = async function (docId, newStatus) {
    if (isLive && db) {
      await db.collection("orders").doc(docId).update({ status: newStatus });
      const ord = orders.find((o) => o.id === docId);
      if (ord?.userId && !ord.userId.startsWith("guest_")) {
        await db.collection("notifications").add({
          userId: ord.userId,
          title: `Order ${ord.orderNumber || docId} → ${newStatus}`,
          body: `Admin updated your order status to ${newStatus}.`,
          createdAtMs: Date.now(),
          createdAtLabel: new Date().toLocaleString(),
        });
      }
    } else {
      const target = orders.find((o) => o.id === docId);
      if (target) target.status = newStatus;
      renderAll();
    }
    toast(`Order updated to ${newStatus}`);
  };

  window.setDealerStatus = async function (uid, status) {
    if (isLive && db) {
      await db.collection("users").doc(uid).update({ dealerStatus: status });
      await db.collection("notifications").add({
        userId: uid,
        title: `Dealer Account ${status.toUpperCase()}`,
        body:
          status === "approved"
            ? "Congratulations! Wholesale bulk pricing is now unlocked in your app."
            : "Your dealer application was rejected by Admin.",
        createdAtMs: Date.now(),
        createdAtLabel: new Date().toLocaleString(),
      });
    } else {
      const target = dealers.find((d) => d.id === uid);
      if (target) target.dealerStatus = status;
      renderAll();
    }
    toast(`Dealer marked as ${status}`);
  };

  window.updateServiceStatus = async function (docId, newStatus) {
    if (isLive && db) {
      await db.collection("service_bookings").doc(docId).update({ status: newStatus });
    } else {
      const target = services.find((s) => s.id === docId);
      if (target) target.status = newStatus;
      renderAll();
    }
    toast(`Ticket updated to ${newStatus}`);
  };

  window.assignTechnician = async function (docId, techName) {
    if (isLive && db) {
      await db.collection("service_bookings").doc(docId).update({ technician: techName });
    } else {
      const target = services.find((s) => s.id === docId);
      if (target) target.technician = techName;
    }
    toast(`Assigned technician: ${techName}`);
  };

  // ==================== MODAL & TABS ====================
  window.closeFbModal = () => $("fbModal").classList.add("hidden");
  window.saveFbConfig = function () {
    try {
      const parsed = JSON.parse($("fbConfigTextarea").value);
      if (!parsed.apiKey || !parsed.projectId) throw new Error("Missing apiKey or projectId");
      localStorage.setItem(LS_ADMIN_FB, JSON.stringify(parsed));
      closeFbModal();
      location.reload();
    } catch (e) {
      toast("Invalid JSON: " + e.message);
    }
  };
  window.loadSamplePreview = function () {
    localStorage.removeItem(LS_ADMIN_FB);
    closeFbModal();
    location.reload();
  };

  document.addEventListener("DOMContentLoaded", () => {
    const savedTheme = localStorage.getItem(LS_THEME) || "light";
    document.documentElement.setAttribute("data-theme", savedTheme);
    $("themeBtn").onclick = () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem(LS_THEME, next);
    };

    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.onclick = () => {
        document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
        document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
        btn.classList.add("active");
        $("panel-" + btn.dataset.panel).classList.add("active");
      };
    });

    $("connectFbBtn").onclick = () => $("fbModal").classList.remove("hidden");
    $("orderSearch").addEventListener("input", renderOrders);
    $("orderStatusFilter").addEventListener("change", renderOrders);
    $("serviceStatusFilter").addEventListener("change", renderServices);

    initFirebase();
  });
})();
