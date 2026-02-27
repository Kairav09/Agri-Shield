# config.py

class Config:
    # Weather thresholds that trigger a drought evaluation
    # These are defaults that can be updated via the dashboard
    THRESHOLDS = {
        'rainfall_mm': 50,      # If rainfall < 50mm over the period
        'temperature_c': 40,    # If temperature > 40C
        'soil_moisture_pct': 20, # If soil moisture < 20%
        'ndvi_score': 0.3       # Normalized Difference Vegetation Index (health < 0.3 is poor)
    }

    # Regions monitored by the agent
    REGIONS = [
        "North Block",
        "South Valley",
        "East Plains",
        "West Highlands",
        "Central Basin"
    ]

    # Agent check interval in seconds (for demo, make it fast)
    AGENT_CHECK_INTERVAL = 30

    # Minimum score needed to trigger a payout (0 to 100)
    # The agent calculates a drought index based on how many thresholds are crossed and by how much
    PAYOUT_TRIGGER_SCORE = 75 
