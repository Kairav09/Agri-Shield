import random
import pandas as pd
from datetime import datetime
from config import Config

class MockDataGenerator:
    def __init__(self):
        self.regions = Config.REGIONS
        self.farmers = self._generate_farmers(50) # Generate 50 mock farmers
        
    def _generate_farmers(self, count):
        """Generates a list of mock farmers registered for insurance."""
        first_names = ["Arjun", "Neha", "Ravi", "Priya", "Vikram", "Sita", "Kiran", "Amit", "Pooja", "Rahul", "Anjali"]
        last_names = ["Sharma", "Patel", "Singh", "Yadav", "Gupta", "Kumar", "Das", "Reddy", "Rao", "Nair"]
        crops = ["Wheat", "Rice", "Cotton", "Sugarcane", "Maize", "Soybean"]
        
        farmers = []
        for i in range(count):
            name = f"{random.choice(first_names)} {random.choice(last_names)}"
            region = random.choice(self.regions)
            crop = random.choice(crops)
            # Insured amount randomly between 10k and 100k
            insured_amount = random.randint(10, 100) * 1000
            
            farmers.append({
                "id": f"F{i+1000}",
                "name": name,
                "region": region,
                "crop": crop,
                "insured_amount": insured_amount,
                "phone": f"+91 {random.randint(9000000000, 9999999999)}",
                "lat": round(random.uniform(20.0, 30.0), 4), # approximate India coords
                "long": round(random.uniform(70.0, 90.0), 4)
            })
        return pd.DataFrame(farmers)

    def get_farmers(self):
        return self.farmers
        
    def get_farmers_in_region(self, region):
        return self.farmers[self.farmers['region'] == region]

    def generate_weather_snapshot(self, force_drought=False, target_region=None):
        """
        Generates current weather conditions for all regions.
        If force_drought is True, it will generate extreme drought conditions 
        for the target_region to demonstrate the trigger.
        """
        weather_data = []
        
        for region in self.regions:
            is_drought = force_drought and region == target_region
            
            if is_drought:
                # Extreme drought conditions
                rainfall = random.uniform(0.0, 15.0)      # mm (very low)
                temp = random.uniform(41.0, 48.0)         # Celsius (very high)
                soil_moisture = random.uniform(5.0, 15.0) # % (very dry)
                ndvi = random.uniform(0.1, 0.25)          # (very poor vegetation)
            else:
                # Normal-ish conditions 
                rainfall = random.uniform(40.0, 150.0)    # mm
                temp = random.uniform(25.0, 38.0)         # Celsius
                soil_moisture = random.uniform(25.0, 60.0)# %
                ndvi = random.uniform(0.4, 0.8)           # (healthy vegetation)

            weather_data.append({
                "timestamp": datetime.now().isoformat(),
                "region": region,
                "rainfall_mm": round(rainfall, 1),
                "temperature_c": round(temp, 1),
                "soil_moisture_pct": round(soil_moisture, 1),
                "ndvi_score": round(ndvi, 2),
                "condition": "Critical Drought" if is_drought else "Normal"
            })
            
        return pd.DataFrame(weather_data)

# Singleton instance for the app to use
generator = MockDataGenerator()
