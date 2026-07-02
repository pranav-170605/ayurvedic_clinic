# AyurSmart - Ayurvedic Clinic Management Platform

AyurSmart is a digital clinic management system and premium marketing website developed for **Shri Vishwashraddha Ayurveda Chikitsalaya**, a single-doctor Ayurvedic clinic run by **Dr. Praveen**.

The platform is designed to run on a local WAMP/MAMP server with a Node.js + Express.js backend and a MySQL database.

---

## 📁 Project Structure

```
ayursmart_v1/
├── README.md
├── frontend/             # Patient-Facing Website & Staff Dashboards
│   ├── index.html        # Premium Landing Page (GSAP, Lightbox, Marquee)
│   ├── login.html        # Unified Clinic Login
│   ├── doctor.html       # Doctor's Workspace Dashboard
│   ├── maker.html        # Medicine Maker's Preparation Board
│   ├── style.css         # Single Master Stylesheet (fully sectioned)
│   └── js/
│       ├── main.js       # GSAP timelines, parallax, particles, FAQs
│       ├── auth.js       # Token validation & session checking
│       ├── doctor.js     # Patient records search, prescriptions, reports
│       └── maker.js      # Prep board column controllers & costing forms
└── backend/              # Express REST API Backend
    ├── package.json
    ├── server.js         # Main entry point (starts Express & serves frontend)
    ├── .env              # DB details and secret keys config
    ├── config/
    │   └── db.js         # mysql2 connection pool provider
    ├── middleware/
    │   └── authMiddleware.js # JWT tokens & route role authorization guards
    ├── controllers/      # MVC controllers
    │   ├── authController.js
    │   ├── patientController.js
    │   ├── prescriptionController.js
    │   ├── treatmentController.js
    │   ├── reminderController.js
    │   └── reportController.js
    ├── routes/           # REST endpoints mapping
    │   ├── auth.js
    │   ├── patients.js
    │   ├── prescriptions.js
    │   ├── treatments.js
    │   ├── reminders.js
    │   └── reports.js
    └── database/
        ├── schema.sql    # Clean database initialization
        └── seed.js       # Demo patients, treatments, histories, credentials
```

---

## 🛠️ WAMP Server & Database Setup

1. **Start WAMP/MAMP Server**:
   - Ensure the Apache web server and **MySQL** services are fully running on your local machine.

2. **Open phpMyAdmin**:
   - Navigate to `http://localhost/phpmyadmin` in your web browser.

3. **Create Database**:
   - Create a new empty database named `ayursmart` with collation `utf8mb4_general_ci`.

4. **Verify Database Configuration**:
   - The backend configuration parameters are stored in `backend/.env`. By default, WAMP MySQL has:
     - Host: `localhost`
     - User: `root`
     - Password: `(empty)`
     - Port: `5000` (for Express)
   - Change these in `backend/.env` if your local MySQL setup requires a password.

---

## 🚀 Backend Installation & Seeding

1. Open a terminal / PowerShell window and navigate to the backend folder:
   ```bash
   cd backend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Import the database schema and load mock demo data:
   ```bash
   npm run seed
   ```
   *This automatically parses `schema.sql` and inserts demo physician accounts, treatments catalog, mock patients, visit logs, and reminders.*

---

## 💻 Running the Application

1. In the `backend` folder, start the development server:
   ```bash
   npm run dev
   ```

2. Once started, open your browser and navigate to:
   - **Public Website**: [http://localhost:5000](http://localhost:5000)
   - **Unified Login Port**: [http://localhost:5000/login.html](http://localhost:5000/login.html)
   - **Doctor Dashboard**: [http://localhost:5000/doctor.html](http://localhost:5000/doctor.html)
   - **Medicine Maker Dashboard**: [http://localhost:5000/maker.html](http://localhost:5000/maker.html)

---

## 🔑 Demo Access Credentials

| Role | Username | Password |
|---|---|---|
| **Doctor (Dr. Praveen)** | `doctor` | `doctor123` |
| **Medicine Maker (Anand)** | `maker` | `maker123` |

---

## 🔄 Functional Lifecycle Flow (How to test)

1. **Log in as Doctor**: Log in using username `doctor` and password `doctor123`.
2. **Search Patient**: In the **Patient Directory**, search for **Aravind Kumar** or type `9876543210`. Click on him to load his complete medical history timeline in the workspace.
3. **Write Prescription**:
   - Click **Prescribe / Diagnose**.
   - Input Symptoms and Diagnosis (e.g. *Kati Shoola*).
   - Enter Medicine details: *Ashwagandha powder*, *1-0-1*, *15 days*, *2 qty*.
   - Click **Save Draft** (It is saved locally but **does not** appear on the Medicine Maker dashboard yet).
   - Locate the Draft under the "Prescriptions" tab on the Patient History, then click **Send to Medicine Maker** (It transitions to status `Sent` and triggers an in-app alert).
4. **Prepare Medicine (Log in as Maker)**:
   - Log in using username `maker` and password `maker123`.
   - The prescription appears in the **New Requests / Pending** board column.
   - Click on the order card, view full herbal requirements. Change status to **Preparing** (moves the card to the progress column).
   - When done, click the card again, set status to **Ready**, enter a preparation cost (e.g., `450.00` INR), add instructions, and click **Update Workflow**.
5. **Doctor Notification & Patient SMS**:
   - Log back into the **Doctor Dashboard**.
   - Note the unread notification alert icon: *"Medicines are READY for Aravind Kumar. Cost: Rs. 450.00"*.
   - Under Aravind Kumar's profile, click the **Reminders Log** tab to inspect the simulated SMS text dispatched to his phone: *"Dear Aravind Kumar, your Ayurvedic medicines from Shri Vishwashraddha Ayurveda Chikitsalaya are ready. Cost: Rs. 450.00..."*
6. **Schedules & Audits**:
   - Under Doctor Dashboard, select **Panchakarma** and schedule a 7-day routine starting tomorrow. Review the generated SMS in the patient log.
   - Navigate to the **Reports & Logs** tab on the Doctor Sidebar. Select **Medicine Report** or **Monthly analytical Audit**, configure dates, and click **Compile Report** to compile revenue totals and top-prescribed herbs. Use the printing features to save reports as PDF files.
