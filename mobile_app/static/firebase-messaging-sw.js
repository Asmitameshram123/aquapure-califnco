/* Firebase Cloud Messaging Service Worker for Web/Android Push Alerts */
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");

self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : {};
  const title = (data.notification && data.notification.title) || "AquaPure Alert";
  const body = (data.notification && data.notification.body) || "Your order or service status was updated.";
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/static/images/icon-192.png",
      badge: "/static/images/icon-192.png",
    })
  );
});
