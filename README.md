# 🩺 DermaTrack — AI Skin Disease Detection & Treatment Platform

![Python](https://img.shields.io/badge/Python-3.11-blue?style=flat-square&logo=python)
![Flask](https://img.shields.io/badge/Flask-3.0-black?style=flat-square&logo=flask)
![TensorFlow](https://img.shields.io/badge/TensorFlow-2.x-orange?style=flat-square&logo=tensorflow)
![ESP32](https://img.shields.io/badge/Hardware-ESP32-red?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-green?style=flat-square)

An AI-powered skin disease detection, treatment guidance, and dermatologist consultation platform built with Deep Learning, Flask, and real-time ESP32 environmental monitoring.

---

## Overview

DermaTrack detects 8 common skin diseases from a photo or live camera capture, provides complete medical guidance — causes, symptoms, precautions, treatments, and cure options — generates a downloadable PDF report, monitors real-time environmental conditions via an ESP32 hardware node, and connects users to nearby dermatologists via Google Maps.

> ⚠️ For educational screening only. Always consult a licensed dermatologist for diagnosis and treatment.

---

## Features

- 🔬 CNN-based detection of 8 skin diseases with confidence scores
- 🔰 Severity classification — Mild / Moderate / Severe
- 💊 Full treatment and cure guidance per condition
- 📥 Downloadable PDF medical report
- 🌡️ Live temperature and humidity monitoring via ESP32 + DHT22
- ⚠️ Real-time environmental disease risk assessment
- 🗺️ Nearby dermatologist finder via Google Maps
- 📷 Live in-browser camera capture support

---

## Diseases Detected

| Disease | Type | Severity |
|---------|------|----------|
| Cellulitis | Bacterial | Moderate–Severe |
| Impetigo | Bacterial | Mild–Moderate |
| Athlete's Foot | Fungal | Mild |
| Nail Fungus | Fungal | Mild–Moderate |
| Ringworm | Fungal | Mild |
| Cutaneous Larva Migrans | Parasitic | Moderate |
| Chickenpox | Viral | Moderate |
| Shingles | Viral | Moderate–Severe |

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Python 3.11 + Flask |
| ML Model | TensorFlow / Keras CNN |
| Image Processing | Pillow + NumPy |
| Frontend | HTML5 + CSS3 + JavaScript |
| PDF Generation | jsPDF |
| Maps | Google Maps + Geolocation API |
| Charts | Chart.js |
| Hardware | ESP32 + DHT22 + OLED + LEDs + Buzzer |

---

## Project Structure
dermatrack/
├── main.py                  # Flask backend, ML inference, sensor API
├── requirements.txt
├── templates/
│   ├── index.html           # Home page
│   ├── analysis.html        # AI analysis + results
│   ├── environment.html     # Live sensor dashboard
│   └── about.html           # Project info
├── static/
│   ├── style.css
│   ├── script.js
│   ├── environment.css
│   └── environment.js
└── esp32_dermatrack/
└── dermatrack_esp32.ino
---

## Setup

```bash
git clone https://github.com/nehal260/dermatrack.git
cd dermatrack
pip install -r requirements.txt
# Place skin_disease_model.h5 in root directory
python main.py
```

Visit `http://127.0.0.1:5000`

---

## ESP32 Configuration

Update these lines in `dermatrack_esp32.ino` before flashing:

```cpp
const char* WIFI_SSID     = "YOUR_WIFI";
const char* WIFI_PASSWORD = "YOUR_PASSWORD";
const char* FLASK_URL     = "http://YOUR_PC_IP:5000/sensor_data";
```

Find your PC IP with `ipconfig` (Windows) or `ifconfig` (Mac/Linux).

---

## Acknowledgements

Built as part of the **EMBS Internship Project**. Medical data referenced from WHO and American Academy of Dermatology.

---

## License

MIT License — free to use for educational and research purposes.