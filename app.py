import os
import json
import logging
from flask import Flask, jsonify, request, render_template

from config import Config
from mock_data import generator
from agent import agent_instance, PAYOUT_HISTORY, NOTIFICATIONS, LATEST_WEATHER

app = Flask(__name__)
PORT = 5000

# Simple log to output during demo
logging.basicConfig(level=logging.INFO, format='%(asctime)s %(message)s')
logger = logging.getLogger('api')

# Flag to track if we've done our initial data seed
_initialized = False

def _ensure_initialized():
    """Lazy initialization: run one agent cycle to seed data on first request."""
    global _initialized
    if not _initialized:
        agent_instance.run_cycle()
        _initialized = True

# ==========================================
# BACKGROUND SCHEDULER (local dev only)
# ==========================================
# Vercel is serverless, so APScheduler only runs locally.
# On Vercel, data refreshes on each /api/weather call instead.
if os.environ.get('VERCEL') is None:
    try:
        from apscheduler.schedulers.background import BackgroundScheduler
        import atexit
        scheduler = BackgroundScheduler()
        scheduler.add_job(func=agent_instance.run_cycle, trigger="interval", seconds=Config.AGENT_CHECK_INTERVAL)
        scheduler.start()
        atexit.register(lambda: scheduler.shutdown())
    except ImportError:
        pass

# ==========================================
# ROUTES - FRONTEND
# ==========================================

@app.route('/')
def dashboard():
    _ensure_initialized()
    return render_template('dashboard.html')

# ==========================================
# ROUTES - API
# ==========================================

@app.route('/api/weather', methods=['GET'])
def get_weather():
    _ensure_initialized()
    # On serverless, refresh data each poll
    if os.environ.get('VERCEL'):
        agent_instance.run_cycle()
    return jsonify(LATEST_WEATHER)

@app.route('/api/farmers', methods=['GET'])
def get_farmers():
    _ensure_initialized()
    return jsonify(generator.get_farmers().to_dict('records'))

@app.route('/api/payouts', methods=['GET'])
def get_payouts():
    _ensure_initialized()
    return jsonify(PAYOUT_HISTORY)
    
@app.route('/api/notifications', methods=['GET'])
def get_notifications():
    _ensure_initialized()
    return jsonify(NOTIFICATIONS)

@app.route('/api/thresholds', methods=['GET', 'POST'])
def manage_thresholds():
    _ensure_initialized()
    if request.method == 'POST':
        new_data = request.json
        clean_data = {
            'rainfall_mm': float(new_data.get('rainfall_mm', agent_instance.thresholds['rainfall_mm'])),
            'temperature_c': float(new_data.get('temperature_c', agent_instance.thresholds['temperature_c'])),
            'soil_moisture_pct': float(new_data.get('soil_moisture_pct', agent_instance.thresholds['soil_moisture_pct'])),
            'ndvi_score': float(new_data.get('ndvi_score', agent_instance.thresholds['ndvi_score']))
        }
        agent_instance.set_thresholds(clean_data)
        return jsonify({"status": "success", "thresholds": agent_instance.thresholds})
    
    return jsonify(agent_instance.thresholds)

@app.route('/api/stats', methods=['GET'])
def get_stats():
    _ensure_initialized()
    total_payouts = sum([p['amount_paid_inr'] for p in PAYOUT_HISTORY])
    stats = {
        "total_payouts_value": total_payouts,
        "total_payouts": len(PAYOUT_HISTORY),
        "farmers_compensated": len(PAYOUT_HISTORY),
        "total_farmers_covered": len(generator.get_farmers()),
        "regions_monitored": len(Config.REGIONS),
        "notifications_sent": len(NOTIFICATIONS)
    }
    return jsonify(stats)

@app.route('/api/agent/trigger', methods=['POST'])
def trigger_agent():
    """Manually trigger a check cycle, optionally forcing a drought in a specific region."""
    _ensure_initialized()
    data = request.json or {}
    force = data.get('force_drought', False)
    target = data.get('target_region')
    
    result = agent_instance.run_cycle(force_drought_scenario=force, target_region=target)
    return jsonify({"status": "success", "result": result})

if __name__ == '__main__':
    agent_instance.run_cycle() 
    logger.info("Crop Insurance Payout Agent API Started.")
    app.run(debug=True, host='0.0.0.0', port=PORT, use_reloader=False)

