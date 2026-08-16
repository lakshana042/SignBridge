import os
import numpy as np
import pandas as pd

# Configuration
DATASET_DIR = '../dataset/landmarks'
NUM_CLASSES = 15
SAMPLES_PER_CLASS = 100
CLASSES = ['HELLO', 'THANK YOU', 'I LOVE YOU', 'YES', 'NO', 'HELP', 'PLEASE', 'SORRY', 'GOOD', 'BAD', 'WHAT', 'WHO', 'WHERE', 'WHEN', 'WHY']

def create_synthetic_data():
    os.makedirs(DATASET_DIR, exist_ok=True)
    
    # 21 landmarks * 3 coordinates (x,y,z) = 63 features
    # For synthetic data, we will just generate clusters of random points 
    # to ensure the model can learn distinguishable classes.
    
    data = []
    labels = []
    
    for i, label in enumerate(CLASSES):
        # Base pattern for this class
        base_pattern = np.random.rand(63)
        
        for _ in range(SAMPLES_PER_CLASS):
            # Add some noise to the base pattern
            noise = np.random.normal(0, 0.05, 63)
            sample = np.clip(base_pattern + noise, 0, 1)
            data.append(sample)
            labels.append(i)
            
    df = pd.DataFrame(data)
    df['label'] = labels
    
    filepath = os.path.join(DATASET_DIR, 'synthetic_landmarks.csv')
    df.to_csv(filepath, index=False)
    print(f"Created synthetic dataset at {filepath}")

if __name__ == '__main__':
    create_synthetic_data()
