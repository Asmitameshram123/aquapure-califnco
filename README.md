# AquaPure — E-Commerce Water Purifier App, Live Admin Panel & AI Automation

Built for **Califnco — Round 1 Technical Assignment (Software Developer - Fresher)** at **₹0 cost** using free-tier tools and a clean Python-first architecture.

---

## 1. Architecture & Tool Choices (₹0 Cost)

| Module | Tech Stack | Why Chosen (Tool Flexibility Note) |
| :--- | :--- | :--- |
| **Mobile App (Customer & Dealer)** | **Python FastAPI** + **Mobile-First Android PWA** | 100% Python backend with installable Android Web App (`manifest.json`, `sw.js`, bottom-nav mobile UI). Chosen so a Python developer can explain and maintain the entire backend/API stack without heavy Android Studio/Node toolchains, while installing cleanly on Android Chrome ("Add to Home screen") or wrapping via PWABuilder. |
| **Database, Auth & Push Alerts** | **Firebase Auth + Firestore + FCM** | Free Spark plan with real-time `onSnapshot()` sync across Mobile App and Admin Panel. |
| **Admin Panel (Live on Vercel)** | **Static HTML/CSS/JS + Firebase Firestore SDK** | Zero-build static dashboard in `admin_panel/` with `vercel.json` for instant 1-command live deployment on Vercel and real-time order/dealer/service updates. |
| **Product Imagery (54 Items)** | **Python Pillow Studio Renderer** | Custom `generate_product_images.py` creates 54 clean, high-resolution, SKU-matched studio product PNGs matching each purifier, dispenser, pump, filter, and spare. |
| **Payments** | **Razorpay Test Mode** (`rzp_test_`) | Zero KYC needed; HMAC-SHA256 signature verification in FastAPI (`mobile_app/app/services/payments.py`). |
| **Maps & Address** | **OpenStreetMap + Leaflet + Nominatim** | 100% free interactive map pin-picker and geocoding (zero credit card unlike Google Maps). |
| **Notifications** | **EmailJS + TextBee SMS** | Free email receipts and Android SMS gateway triggered via `/api/notifications/send`. |
| **AI Daily Instagram Automation** | **n8n (Docker) + Python Poster (`daily_instagram_poster.py`)** | `docker-compose.yml` + importable `n8n_instagram_daily_workflow.json` + standalone Python pipeline using Gemini/Groq (captions), Hugging Face Inference API (AI images), ImgBB/Cloudinary (hosting), and Meta Graph API (Instagram). |

---

## 2. Folder Structure

```text
Califnco_task/
├── mobile_app/
│   ├── app/
│   │   ├── main.py                  # FastAPI entry point, APIs & PWA routes
│   │   ├── config.py                # .env loader & public client config
│   │   ├── data/catalog.py          # 54-item catalog (Customer & Dealer prices)
│   │   ├── models/schemas.py        # Pydantic v2 request/response models
│   │   └── services/
│   │       ├── payments.py          # Razorpay Test Mode & HMAC verification
│   │       └── notifications.py     # EmailJS & TextBee SMS integrations
│   ├── scripts/
│   │   ├── generate_product_images.py
│   │   └── generate_icons.py
│   ├── static/
│   │   ├── css/app.css
│   │   ├── js/firebase-bridge.js    # Firebase Auth, Firestore & FCM bridge
│   │   ├── js/app.js                # Mobile UI, OSM Maps, Cart, Referral, Dark Mode
│   │   ├── images/products/*.png    # 54 generated product images
│   │   ├── manifest.json
│   │   ├── sw.js
│   │   └── firebase-messaging-sw.js
│   └── templates/index.html
├── admin_panel/
│   ├── index.html                   # Live Vercel Admin Console
│   ├── styles.css
│   ├── admin.js                     # Real-time Firestore onSnapshot listeners
│   ├── firebase-config.js
│   └── vercel.json
├── ai_automation/
│   ├── docker-compose.yml           # n8n (+ optional WAHA WhatsApp) container
│   ├── n8n_instagram_daily_workflow.json
│   ├── export_catalog_sheet.py      # Exports 54 items to products_sheet.csv
│   └── daily_instagram_poster.py    # Python daily automation + --dry-run
├── tests/
│   └── test_api.py                  # Pytest verification suite
├── firestore.rules
├── requirements.txt
└── .env.example
```

---

## 3. Quick Start (Run Locally in 2 Minutes)

### Step 1: Install Dependencies & Configure `.env`
```powershell
cd c:\Users\tejas_q8caleq\OneDrive\Desktop\Califnco_task
pip install -r requirements.txt
copy .env.example .env
```
Fill in your free Firebase Web Config keys in `.env` (or paste the Firebase JSON directly inside the app's **Profile → Connect Firebase Keys** dialog!).

### Step 2: Run the Mobile App (FastAPI)
```powershell
cd mobile_app
uvicorn app.main:app --reload --port 8000
```
Open **http://localhost:8000** in Chrome (or open Chrome DevTools mobile view / your Android phone on the same Wi-Fi and tap **Install App**!).

### Step 3: Run the Admin Panel Locally or Deploy Live to Vercel
**Local preview:**
```powershell
python -m http.server 8080 -d admin_panel
```
**Deploy Live on Vercel (Mandatory):**
1. Push this folder to a GitHub repository (or install Vercel CLI).
2. In Vercel: **Add New Project → Import Repo → Set Root Directory to `admin_panel`** → Deploy (zero build command needed!).
3. Open your live `https://<your-app>.vercel.app` URL and click **Connect Firebase** (or fill `admin_panel/firebase-config.js` before deploying).

---

## 4. Firebase Setup Checklist (Free Spark Plan)
1. Go to [Firebase Console](https://console.firebase.google.com/) → Create project (disable Google Analytics if you want fastest setup).
2. **Authentication** → Get Started → Enable **Email/Password** provider.
3. **Firestore Database** → Create Database → Start in **Test Mode** (or paste `firestore.rules` from this repo).
4. **Project Settings → Your Apps → Web App (`</>`)** → Copy the `firebaseConfig` object into `.env` (and into `admin_panel/firebase-config.js` or the UI modal).
5. *(Optional for Push)* **Cloud Messaging → Web Push certificates** → Generate key pair → paste into `FIREBASE_VAPID_KEY` in `.env`.

---

## 5. AI Automation Setup (Daily Instagram Poster)

### Option A: n8n in Docker (Suggested Stack)
1. Ensure Docker Desktop is running, then start n8n:
   ```powershell
   cd ai_automation
   docker compose up -d
   ```
2. Open **http://localhost:5678**, create your local owner account, and click **Import from File** → select `ai_automation/n8n_instagram_daily_workflow.json`.
3. Import `ai_automation/products_sheet.csv` into **Google Sheets** and connect your Google Sheets credential + Sheet ID in the two Google Sheets nodes.
4. Add your free keys (`GEMINI_API_KEY`, `HF_API_TOKEN`, `IMGBB_API_KEY`, `IG_USER_ID`, `META_ACCESS_TOKEN`) in `.env` and activate the workflow!

### Option B: Python Script Automation (Zero Docker Required)
Test right now with `--dry-run` (generates a real caption + hashtags and product image in `ai_automation/output/`):
```powershell
python ai_automation/daily_instagram_poster.py --dry-run
```
Schedule daily at 9:00 AM via Windows Task Scheduler (or GitHub Actions cron) running `python ai_automation/daily_instagram_poster.py`.

---

## 6. Mandatory Screen Recording Flow (3-Way Live Sync)
Arrange 3 windows on screen:
1. **Mobile App** (`http://localhost:8000`)
2. **Live Vercel Admin Panel** (`https://your-admin.vercel.app`)
3. **Firebase Firestore Console** (`orders` / `users` / `service_bookings` collections)

Demonstrate live:
1. **Customer Order**: Add a water purifier to Cart → Pick location on OpenStreetMap → Apply referral code `AQUA250` → Pay via Razorpay Test Mode → Watch the order appear **automatically** in the Vercel Admin Panel and Firestore Console!
2. **Dealer Approval & Wholesale Pricing**: Sign up as a Dealer in the Mobile App (`dealerStatus: "pending"`) → Click **Approve** in the Vercel Admin Panel → Watch wholesale prices & bulk buttons unlock in the Mobile App!
3. **Service Booking**: Book an RO filter service in the Mobile App → Assign a technician & update status in the Admin Panel Service Desk!
