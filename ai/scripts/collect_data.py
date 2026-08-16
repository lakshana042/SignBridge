import cv2
import os

# Configuration
DATASET_DIR = '../dataset/raw'
NUM_CLASSES = 15
SAMPLES_PER_CLASS = 100
CLASSES = ['HELLO', 'THANK YOU', 'I LOVE YOU', 'YES', 'NO', 'HELP', 'PLEASE', 'SORRY', 'GOOD', 'BAD', 'WHAT', 'WHO', 'WHERE', 'WHEN', 'WHY']

def create_dirs():
    for label in CLASSES:
        path = os.path.join(DATASET_DIR, label)
        os.makedirs(path, exist_ok=True)

def collect_data():
    create_dirs()
    cap = cv2.VideoCapture(0)
    
    for label in CLASSES:
        print(f"Preparing to collect data for class: {label}")
        print("Press 's' to start collecting...")
        
        while True:
            ret, frame = cap.read()
            if not ret: continue
            
            cv2.putText(frame, f"Ready: {label}. Press 's' to start.", (10, 50), 
                        cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 255, 0), 2)
            cv2.imshow('Frame', frame)
            
            if cv2.waitKey(1) & 0xFF == ord('s'):
                break
                
        print(f"Collecting {SAMPLES_PER_CLASS} samples for {label}...")
        for i in range(SAMPLES_PER_CLASS):
            ret, frame = cap.read()
            if not ret: continue
            
            cv2.putText(frame, f"Collecting: {label} [{i+1}/{SAMPLES_PER_CLASS}]", (10, 50), 
                        cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 0, 255), 2)
            cv2.imshow('Frame', frame)
            
            filepath = os.path.join(DATASET_DIR, label, f"{i}.jpg")
            cv2.imwrite(filepath, frame)
            cv2.waitKey(50) # 50ms delay between captures
            
    cap.release()
    cv2.destroyAllWindows()

if __name__ == '__main__':
    collect_data()
