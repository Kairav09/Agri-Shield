# Crop Insurance Payout Agent

An autonomous logic-based agent built for a 24-hour hackathon that monitors satellite and weather data to trigger automated insurance payouts to farmers during drought conditions.

## 🏆 Hackathon Problem Statement

**Problem:** Manual claim processing for crop insurance during drought conditions is slow, inefficient, and leaves farmers waiting for crucial funds.

**Solution:** An automated agent that continuously monitors regional weather metrics against configurable smart-contract thresholds. When extreme drought conditions are detected, it autonomously initiates payouts and sends SMS notifications to affected farmers, drastically reducing administrative overhead.

---

## ✨ Features

- **Autonomous Monitoring Engine**: Uses `APScheduler` to run continuous evaluations of weather data every 30 seconds.
- **Smart Thresholds**: Evaluates multiple factors (Rainfall, Temperature, Soil Moisture, NDVI) to calculate a drought severity score.
- **Mock Data Generator**: Real-time generation of realistic weather metrics and a mock farmer database using `pandas`.
- **Automated Payout Workflow**: Instantly creates transaction records for eligible farmers when thresholds are breached.
- **Real-time Dashboard**: A modern, glassmorphism UI to track live stats, view recent payouts, access satellite feeds, and adjust contract thresholds on the fly.

---

## 🛠️ Tech Stack

- **Backend/API:** Python, Flask, APScheduler
- **Data Processing:** Pandas
- **Frontend:** HTML5, CSS3, Vanilla JS (No heavy frameworks for speed)
- **UI Design:** Inter Font, FontAwesome, Custom CSS Glassmorphism

---

## 🚀 How to Run

### Prerequisites

Make sure you have Python 3.8+ installed.

### 1. Install Dependencies

```bash
pip install flask pandas apscheduler
```

### 2. Run the Application

```bash
python app.py
```

### 3. Open the Dashboard

Navigate to `http://localhost:5000` in your web browser.

---

## 🎮 Demo Guide (For Judges)

1. **Dashboard Overview**: Note the real-time weather feed simulating satellite data.
2. **Normal Operation**: Watch the "Agent Status" dot pulse green as it checks conditions every 30s.
3. **Trigger a Drought**:
   - Under "Demo Controls" on the left, select a region (e.g., "North Block").
   - Click **Force Drought**.
4. **Observe Automation**:
   - The UI will flash an alert.
   - Watch the **Payouts Triggered** and **Farmers Compensated** metrics instantly increase.
   - Scroll down to see new transactions in the **Recent Payouts** table.
   - Check the **Farmer SMS Log** to see the automated messages sent.
5. **Adjust Thresholds**: Use the form to change the "Smart Contract" rules dynamically and see how it affects future automated evaluations.

---

## 📁 Project Structure

```text
├── agent.py               # Core drought detection and payout logic
├── app.py                 # Flask server and API endpoints
├── config.py              # Central configuration and default thresholds
├── mock_data.py           # Pandas data generation (Farmers & Weather)
├── requirements.txt       # Dependencies
├── static/
│   ├── css/style.css      # Dashboard styling
│   └── js/dashboard.js    # Frontend dynamic updates
└── templates/
    └── dashboard.html     # Main dashboard interface
```

---

_Built with ❤️ during the 24hr Hackathon._
