import os
import cv2
import tempfile
import numpy as np
from fastapi import FastAPI, UploadFile, File
from ultralytics import YOLO

app = FastAPI(title="DubStudio Video Analysis Service")

yolo_model = YOLO("yolov8n.pt")  # auto-downloads pretrained COCO weights on first run

FACE_PROTO = "models/deploy.prototxt"
FACE_MODEL = "models/res10_300x300_ssd_iter_140000.caffemodel"
face_net = cv2.dnn.readNetFromCaffe(FACE_PROTO, FACE_MODEL)
FACE_CONFIDENCE_THRESHOLD = 0.6


def detect_camera_motion(prev_gray, curr_gray):
    flow = cv2.calcOpticalFlowFarneback(prev_gray, curr_gray, None, 0.5, 3, 15, 3, 5, 1.2, 0)
    avg_dx = float(np.mean(flow[..., 0]))
    avg_dy = float(np.mean(flow[..., 1]))
    magnitude = (avg_dx**2 + avg_dy**2) ** 0.5
    if magnitude < 0.5:
        return "static"
    elif abs(avg_dx) > abs(avg_dy):
        return "pan"
    else:
        return "tilt_or_zoom"


def iou(boxA, boxB):
    xA = max(boxA[0], boxB[0]); yA = max(boxA[1], boxB[1])
    xB = min(boxA[2], boxB[2]); yB = min(boxA[3], boxB[3])
    interArea = max(0, xB - xA) * max(0, yB - yA)
    boxAArea = (boxA[2] - boxA[0]) * (boxA[3] - boxA[1])
    boxBArea = (boxB[2] - boxB[0]) * (boxB[3] - boxB[1])
    return interArea / float(boxAArea + boxBArea - interArea + 1e-6)


@app.post("/analyze-frame-full")
async def analyze_frame_full(file: UploadFile = File(...)):
    video_bytes = await file.read()
    with tempfile.NamedTemporaryFile(suffix=".mp4", delete=False) as tmp:
        tmp.write(video_bytes)
        tmp_path = tmp.name

    cap = cv2.VideoCapture(tmp_path)
    fps = cap.get(cv2.CAP_PROP_FPS) or 25
    frame_interval = max(int(fps), 1)

    results = []
    prev_gray = None
    frame_idx = 0

    while True:
        ret, frame = cap.read()
        if not ret:
            break
        if frame_idx % frame_interval == 0:
            timestamp = frame_idx / fps
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)

            detections = yolo_model(frame, verbose=False)[0]
            objects = [
                {"label": yolo_model.names[int(box.cls)], "confidence": round(float(box.conf), 2)}
                for box in detections.boxes
            ]

            camera_motion = detect_camera_motion(prev_gray, gray) if prev_gray is not None else "static"
            prev_gray = gray

            results.append({
                "timestamp_sec": round(timestamp, 1),
                "objects_detected": objects,
                "camera_motion": camera_motion,
            })
        frame_idx += 1

    cap.release()
    os.remove(tmp_path)

    return {"frame_count_analyzed": len(results), "frames": results}


@app.post("/detect-track-faces")
async def detect_track_faces(file: UploadFile = File(...)):
    video_bytes = await file.read()
    with tempfile.NamedTemporaryFile(suffix=".mp4", delete=False) as tmp:
        tmp.write(video_bytes)
        tmp_path = tmp.name

    cap = cv2.VideoCapture(tmp_path)
    fps = cap.get(cv2.CAP_PROP_FPS) or 25
    frame_interval = max(int(fps / 2), 1)  # sample twice per second

    characters = []
    frame_idx = 0

    while True:
        ret, frame = cap.read()
        if not ret:
            break
        if frame_idx % frame_interval == 0:
            timestamp = frame_idx / fps
            h, w = frame.shape[:2]
            blob = cv2.dnn.blobFromImage(frame, 1.0, (300, 300), (104.0, 177.0, 123.0))
            face_net.setInput(blob)
            detections = face_net.forward()

            current_boxes = []
            for i in range(detections.shape[2]):
                confidence = detections[0, 0, i, 2]
                if confidence < FACE_CONFIDENCE_THRESHOLD:
                    continue
                box = detections[0, 0, i, 3:7] * np.array([w, h, w, h])
                x1, y1, x2, y2 = box.astype(int)
                x1, y1 = max(0, x1), max(0, y1)
                x2, y2 = min(w, x2), min(h, y2)
                if x2 > x1 and y2 > y1:
                    current_boxes.append((x1, y1, x2, y2))

            for box in current_boxes:
                matched = None
                for c in characters:
                    if iou(c["last_box"], box) > 0.3:
                        matched = c
                        break
                if matched:
                    matched["last_box"] = box
                    matched["last_seen"] = timestamp
                    matched["appearances"] += 1
                else:
                    characters.append({
                        "last_box": box,
                        "first_seen": timestamp,
                        "last_seen": timestamp,
                        "appearances": 1,
                    })
        frame_idx += 1

    cap.release()
    os.remove(tmp_path)

    result_characters = [
        {
            "character_id": f"char_{i+1}",
            "first_seen_sec": round(c["first_seen"], 1),
            "last_seen_sec": round(c["last_seen"], 1),
            "appearances_count": c["appearances"],
        }
        for i, c in enumerate(characters) if c["appearances"] >= 2
    ]

    return {"characters_detected": len(result_characters), "characters": result_characters}


@app.get("/health")
async def health():
    return {"status": "ok"}