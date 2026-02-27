import json
import logging
import uuid
from datetime import datetime
from config import Config
from mock_data import generator

# Set up simple logging for the agent
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger('agent')

# Global stores for demo (normally would use a DB)
PAYOUT_HISTORY = []
NOTIFICATIONS = []
LATEST_WEATHER = []

class DroughtMonitorAgent:
    def __init__(self):
        self.thresholds = Config.THRESHOLDS.copy()
        
    def set_thresholds(self, new_thresholds):
        """Update thresholds via API/Dashboard."""
        self.thresholds.update(new_thresholds)
        logger.info(f"Thresholds updated: {self.thresholds}")
        
    def evaluate_weather(self, weather_df):
        """
        Evaluate current weather data against thresholds to calculate a drought severity score.
        Returns a list of regions that triggered a payout.
        """
        global LATEST_WEATHER
        LATEST_WEATHER = {}
        alerts = []
        
        for index, row in weather_df.iterrows():
            score = 0
            
            # Simple scoring logic: 25 points max per metric if threshold violated
            if row['rainfall_mm'] <= self.thresholds['rainfall_mm']:
                severity = (self.thresholds['rainfall_mm'] - row['rainfall_mm']) / self.thresholds['rainfall_mm']
                score += min(25, 25 * (1 + severity))
                
            if row['temperature_c'] >= self.thresholds['temperature_c']:
                severity = (row['temperature_c'] - self.thresholds['temperature_c']) / 10 # 10 deg over maxes it out
                score += min(25, 25 * severity)
                
            if row['soil_moisture_pct'] <= self.thresholds['soil_moisture_pct']:
                severity = (self.thresholds['soil_moisture_pct'] - row['soil_moisture_pct']) / self.thresholds['soil_moisture_pct']
                score += min(25, 25 * (1 + severity))
                
            if row['ndvi_score'] <= self.thresholds['ndvi_score']:
                severity = (self.thresholds['ndvi_score'] - row['ndvi_score']) / self.thresholds['ndvi_score']
                score += min(25, 25 * (1 + severity))
                
            logger.info(f"Region {row['region']} drought score: {score:.1f}/100")
            
            if score >= Config.PAYOUT_TRIGGER_SCORE:
                alerts.append(row['region'])
                
            LATEST_WEATHER[row['region']] = {
                "rainfall": row['rainfall_mm'],
                "temperature": row['temperature_c'],
                "soil_moisture": row['soil_moisture_pct'],
                "ndvi": row['ndvi_score'],
                "condition": row['condition'],
                "drought_score": score
            }
                
        return alerts

    def process_payouts(self, triggered_regions):
        """
        Executes mock payouts for all insured farmers in affected regions.
        """
        for region in triggered_regions:
            farmers_df = generator.get_farmers_in_region(region)
            
            if farmers_df.empty:
                logger.info(f"No insured farmers found in triggered region: {region}")
                continue
                
            logger.warning(f"🚨 TRIGGERING PAYOUTS for {len(farmers_df)} farmers in {region}!")
            
            for index, farmer in farmers_df.iterrows():
                # Generate transaction receipt
                txn_id = f"TXN-{uuid.uuid4().hex[:8].upper()}"
                
                # We pay 50% of insured amount for partial loss, or 100% for total. (Simplified to 100% here)
                payout_amount = farmer['insured_amount']
                
                payout_record = {
                    "tx_hash": txn_id,
                    "timestamp": datetime.now().isoformat(),
                    "farmer_id": farmer['id'],
                    "farmer": farmer['name'],
                    "region": region,
                    "crop": farmer['crop'],
                    "amount": payout_amount,
                    "amount_paid_inr": payout_amount,
                    "status": "COMPLETED"
                }
                
                PAYOUT_HISTORY.append(payout_record)
                
                # Mock notification (SMS/Email)
                notification = {
                    "id": str(uuid.uuid4()),
                    "timestamp": datetime.now().isoformat(),
                    "farmer_id": farmer['id'],
                    "phone": farmer['phone'],
                    "message": f"ALERT: Severe drought detected in {region}. ₹{payout_amount} has been automatically transferred to your account (Ref: {txn_id}). Stay safe.",
                    "status": "DELIVERED"
                }
                NOTIFICATIONS.append(notification)
                
    def run_cycle(self, force_drought_scenario=False, target_region=None):
        """
        Runs one full check cycle: fetch -> evaluate -> trigger -> notify.
        """
        logger.info("=== Starting Monitoring Cycle ===")
        
        # 1. Ingest satellite/sensor data
        logger.info(f"Fetching latest satellite & weather data... (Force Drought: {force_drought_scenario})")
        weather_df = generator.generate_weather_snapshot(force_drought_scenario, target_region)
        
        # 2. Evaluate against smart contract thresholds
        triggered_regions = self.evaluate_weather(weather_df)
        
        # 3. Execute automated payouts if thresholds breached
        if triggered_regions:
            self.process_payouts(triggered_regions)
        else:
            logger.info("No actionable thresholds breached. Holding payouts.")
            
        logger.info("=== Cycle Complete ===")
        return {
            "triggered_regions": triggered_regions,
            "payouts_processed": len([p for p in PAYOUT_HISTORY if p['region'] in triggered_regions]) if triggered_regions else 0
        }

agent_instance = DroughtMonitorAgent()
