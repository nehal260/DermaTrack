import sys
print("Python executable:", sys.executable)
print("Python version:", sys.version)

from flask import Flask, request, render_template, jsonify, send_file
import tensorflow as tf
from tensorflow.keras.models import load_model
from tensorflow.keras.preprocessing.image import img_to_array
from PIL import Image
import numpy as np
import os
import io
import base64
from datetime import datetime
from collections import deque

# ─── SENSOR STATE ────────────────────────────────────────────────────────────
# Stores the latest reading from ESP32 in memory
latest_sensor = {
    "temperature": None,
    "humidity":    None,
    "heat_index":  None,
    "risk_level":  None,
    "risk_label":  "No Data",
    "timestamp":   None,
    "connected":   False
}

# Rolling history: last 60 readings (5 min at 5s interval)
sensor_history = deque(maxlen=60)

script_dir = os.path.dirname(os.path.abspath(__file__))
os.chdir(script_dir)

app = Flask(__name__)

try:
    model = load_model("skin_disease_model.h5", compile=False)
    print("Model loaded successfully!")
except Exception as e:
    print(f"Error loading model: {e}")
    model = None

# 8 classes as per training notebook output
class_names = [
    "Cellulitis",
    "Impetigo",
    "Athlete-Foot",
    "Nail-Fungus",
    "Ringworm",
    "Cutaneous-Larva-Migrans",
    "Chickenpox",
    "Shingles"
]

disease_info = {
    "Cellulitis": {
        "description": "Cellulitis is a common bacterial skin infection causing redness, swelling, and pain. It can spread rapidly and affect deeper skin layers requiring prompt medical attention.",
        "severity": "Moderate to Severe", "contagious": "No",
        "causes": ["Bacterial infection (Streptococcus/Staphylococcus)", "Skin cuts or wounds", "Insect bites", "Weakened immune system"],
        "symptoms": ["Redness and swelling", "Warmth and tenderness", "Pain or soreness", "Fever and chills", "Skin tightness"],
        "precautions": [
            "Keep the affected area clean and dry.",
            "Take antibiotics as prescribed by your doctor.",
            "Avoid tight clothing that may irritate the affected area.",
            "Rest and elevate the affected limb to reduce swelling.",
            "Seek immediate medical help if red streaks appear or fever worsens.",
            "Complete the full antibiotic course even if symptoms improve.",
            "Apply cool compresses to reduce swelling."
        ],
        "treatments": ["Oral/IV antibiotics (Penicillin, Cephalexin)", "Pain relievers (Ibuprofen)", "Elevation of affected limb", "Wound care and dressing"],
        "when_to_see_doctor": "Immediately if fever above 38°C, rapidly spreading redness, or red streaks develop.",
        "color": "#e74c3c", "icon": "🔴"
    },
    "Impetigo": {
        "description": "Impetigo is a highly contagious bacterial skin infection mainly affecting children. It appears as red sores that rupture and form yellowish-brown crusts, primarily around nose and mouth.",
        "severity": "Mild to Moderate", "contagious": "Yes - Highly",
        "causes": ["Staphylococcus aureus bacteria", "Streptococcus pyogenes bacteria", "Skin-to-skin contact", "Sharing contaminated items"],
        "symptoms": ["Red sores around nose and mouth", "Blisters that burst and crust", "Itchy rash", "Honey-colored crusts", "Swollen lymph nodes"],
        "precautions": [
            "Wash hands frequently with soap and water.",
            "Avoid scratching the infected areas.",
            "Cover infected areas with a clean, dry bandage.",
            "Avoid contact with others until treatment starts.",
            "Do not share towels, bedding, or clothing.",
            "Wash contaminated items in hot water.",
            "Keep nails short to prevent scratching."
        ],
        "treatments": ["Topical antibiotics (Mupirocin)", "Oral antibiotics if severe", "Gentle cleansing of crusts", "Keep area clean and dry"],
        "when_to_see_doctor": "Within 24-48 hours as it's highly contagious and spreads quickly.",
        "color": "#f39c12", "icon": "🟡"
    },
    "Athlete-Foot": {
        "description": "Athlete's foot (tinea pedis) is a fungal infection that usually begins between the toes. It commonly occurs when feet become sweaty in tight-fitting shoes, causing itching, stinging, and burning.",
        "severity": "Mild", "contagious": "Yes",
        "causes": ["Fungal infection (Trichophyton)", "Warm moist environments", "Walking barefoot in public areas", "Tight shoes"],
        "symptoms": ["Itching and burning between toes", "Cracked/peeling skin", "Redness and blisters", "Soft white skin between toes", "Foul odor"],
        "precautions": [
            "Keep feet clean and dry, especially between toes.",
            "Wear breathable socks and shoes.",
            "Use antifungal powders or sprays as prescribed.",
            "Avoid walking barefoot in pools, gyms, and locker rooms.",
            "Change socks daily and rotate shoes.",
            "Do not share shoes, socks or towels.",
            "Wear sandals in public showers."
        ],
        "treatments": ["Antifungal creams (Clotrimazole, Miconazole)", "Antifungal powder", "Oral antifungals for severe cases", "Keep feet dry"],
        "when_to_see_doctor": "If OTC treatments fail after 2 weeks, or if you have diabetes.",
        "color": "#27ae60", "icon": "🟢"
    },
    "Nail-Fungus": {
        "description": "Nail fungus (onychomycosis) begins as a white or yellow spot under the nail tip. It can cause the nail to discolor, thicken and crumble at the edge, and may spread to other nails.",
        "severity": "Mild to Moderate", "contagious": "Yes",
        "causes": ["Dermatophyte fungi", "Warm moist environments", "Walking barefoot in public", "Nail injury", "Aging"],
        "symptoms": ["Thickened nails", "Yellowed/brownish discoloration", "Brittle or crumbly nails", "Nail separated from bed", "Foul smell"],
        "precautions": [
            "Keep nails trimmed short and clean.",
            "Avoid wearing tight shoes or socks.",
            "Use antifungal treatments as prescribed.",
            "Do not share nail care items.",
            "Wear sandals in public showers and pool areas.",
            "Keep feet dry; change socks when sweaty.",
            "Disinfect nail clippers after use."
        ],
        "treatments": ["Oral antifungals (Terbinafine)", "Medicated nail polish (Ciclopirox)", "Medicated nail cream", "Nail removal in severe cases"],
        "when_to_see_doctor": "If pain occurs, nail is very thick, or condition spreads.",
        "color": "#8e44ad", "icon": "🟣"
    },
    "Ringworm": {
        "description": "Ringworm (tinea corporis) is a fungal infection — not a worm — characterized by a ring-shaped rash with clearer skin in the middle. It can affect skin, scalp, feet, and nails.",
        "severity": "Mild", "contagious": "Yes - Highly",
        "causes": ["Fungal infection (Dermatophytes)", "Contact with infected person/animal", "Contaminated soil contact", "Sharing personal items"],
        "symptoms": ["Ring-shaped red rash", "Scaly, dry skin", "Itching and burning", "Hair loss on scalp if affected", "Slightly raised border"],
        "precautions": [
            "Keep the affected area clean and dry.",
            "Apply antifungal creams or ointments as prescribed.",
            "Avoid sharing towels, clothes, or bedding.",
            "Avoid scratching to prevent spreading.",
            "Wash hands after touching affected area.",
            "Keep children away from infected individuals.",
            "Treat pets if they appear infected."
        ],
        "treatments": ["Topical antifungals (Clotrimazole, Terbinafine)", "Oral antifungals if scalp involved", "Keep area dry", "Antifungal shampoo"],
        "when_to_see_doctor": "If no improvement in 2 weeks or if scalp/nails are affected.",
        "color": "#e67e22", "icon": "🟠"
    },
    "Cutaneous-Larva-Migrans": {
        "description": "Cutaneous larva migrans is a skin infection caused by hookworm larvae creating a distinctive snake-like, winding rash that moves across the skin with intense itching.",
        "severity": "Moderate", "contagious": "No (from soil, not person-to-person)",
        "causes": ["Hookworm larvae (from dog/cat feces)", "Walking barefoot on contaminated sand/soil", "Contact with infected soil", "Tropical/subtropical regions"],
        "symptoms": ["Itchy, winding red tracks on skin", "Intense itching (worse at night)", "Small blisters along the track", "Crawling sensation", "Most common on feet/buttocks"],
        "precautions": [
            "Avoid walking barefoot in areas where hookworm larvae are present.",
            "Use topical treatments as prescribed.",
            "Consult a healthcare provider for oral medication.",
            "Keep the affected area clean and avoid scratching.",
            "Wear shoes on beaches and sandboxes.",
            "Avoid sitting directly on sand.",
            "Deworm pets regularly."
        ],
        "treatments": ["Topical Thiabendazole", "Oral Ivermectin or Albendazole", "Antihistamines for itching", "Avoid scratching"],
        "when_to_see_doctor": "Within a few days as larvae can migrate further into body.",
        "color": "#1abc9c", "icon": "🔵"
    },
    "Chickenpox": {
        "description": "Chickenpox (varicella) is a highly contagious viral infection causing an itchy, blister-like rash all over the body. The virus can reactivate later in life as shingles.",
        "severity": "Moderate", "contagious": "Yes - Extremely",
        "causes": ["Varicella-zoster virus", "Direct contact with infected person", "Airborne transmission", "Touching rash blisters"],
        "symptoms": ["Itchy blistering rash", "Red spots over whole body", "Fever and headache", "Loss of appetite", "Tiredness and fatigue"],
        "precautions": [
            "Stay hydrated and rest.",
            "Use calamine lotion to relieve itching.",
            "Avoid scratching to prevent scarring.",
            "Stay isolated to prevent virus spread.",
            "Trim fingernails to reduce scratching damage.",
            "Take Acetaminophen for fever (NOT aspirin).",
            "Get vaccinated if not previously infected."
        ],
        "treatments": ["Antiviral (Acyclovir) for severe cases", "Calamine lotion", "Antihistamines", "Fever reducers (not aspirin)", "Cool oatmeal baths"],
        "when_to_see_doctor": "If high fever, difficulty breathing, rash on eyes, or severe headache develops.",
        "color": "#3498db", "icon": "🔵"
    },
    "Shingles": {
        "description": "Shingles (herpes zoster) is a painful viral infection caused by reactivation of the varicella-zoster virus. It causes a painful rash, usually on one side of the torso, and can have lasting nerve pain.",
        "severity": "Moderate to Severe", "contagious": "Partially",
        "causes": ["Reactivation of varicella-zoster virus", "Weakened immune system", "Stress", "Aging (50+ years)", "Certain medications"],
        "symptoms": ["Pain, burning, or tingling", "Sensitivity to touch", "Red rash after pain starts", "Fluid-filled blisters", "Itching and fever"],
        "precautions": [
            "Use antiviral medications as prescribed.",
            "Apply cool compresses to reduce pain.",
            "Avoid scratching the rash.",
            "Keep rash covered to prevent spreading.",
            "Get the shingles vaccination if at risk.",
            "Manage stress levels.",
            "Consult doctor immediately at first sign."
        ],
        "treatments": ["Antivirals (Acyclovir, Valacyclovir)", "Pain relievers", "Numbing agents (Lidocaine patch)", "Corticosteroids", "Nerve pain medications"],
        "when_to_see_doctor": "Immediately — early treatment within 72 hours of rash is critical.",
        "color": "#c0392b", "icon": "🔴"
    }
}


def preprocess_image(img, target_size=(150, 150)):
    if img.mode != 'RGB':
        img = img.convert('RGB')
    img = img.resize(target_size, Image.LANCZOS)
    img_array = img_to_array(img)
    img_array = np.expand_dims(img_array, axis=0)
    img_array = img_array / 255.0
    return img_array


# =========================
# PAGE ROUTES
# =========================

@app.route("/")
def index():
    return render_template("index.html")


@app.route("/analysis")
def analysis():
    return render_template("analysis.html")


@app.route("/about")
def about():
    return render_template("about.html")


# =========================
# PREDICTION ROUTE
# =========================

@app.route("/predict", methods=["POST"])
def predict():
    if model is None:
        return jsonify({"error": "Model not loaded. Please check server logs."}), 500

    file = request.files.get("file")
    if not file:
        return jsonify({"error": "No file provided"}), 400

    try:
        image = Image.open(file.stream)

        buffered = io.BytesIO()
        if image.mode != "RGB":
            image = image.convert("RGB")
        image.save(buffered, format="JPEG", quality=85)
        img_base64 = base64.b64encode(buffered.getvalue()).decode("utf-8")

        processed_image = preprocess_image(image)
        prediction = model.predict(processed_image, verbose=0)

        predicted_idx  = np.argmax(prediction[0])
        confidence     = float(prediction[0][predicted_idx])
        predicted_class = class_names[predicted_idx]
        confidence_pct = round(confidence * 100, 2)

        top_indices = np.argsort(prediction[0])[::-1][:3]
        top_predictions = [
            {"disease": class_names[i], "confidence": round(float(prediction[0][i]) * 100, 2)}
            for i in top_indices
        ]

        all_confidences = sorted([
            {"disease": class_names[i], "confidence": round(float(prediction[0][i]) * 100, 2)}
            for i in range(len(class_names))
        ], key=lambda x: x["confidence"], reverse=True)

        info = disease_info.get(predicted_class, {})

        return jsonify({
            "predicted_disease": predicted_class,
            "confidence":        confidence_pct,
            "severity":          info.get("severity", "Unknown"),
            "contagious":        info.get("contagious", "Unknown"),
            "description":       info.get("description", ""),
            "causes":            info.get("causes", []),
            "symptoms":          info.get("symptoms", []),
            "precautions":       info.get("precautions", []),
            "treatments":        info.get("treatments", []),
            "when_to_see_doctor": info.get("when_to_see_doctor", ""),
            "color":             info.get("color", "#333"),
            "icon":              info.get("icon", "🔍"),
            "top_predictions":   top_predictions,
            "all_confidences":   all_confidences,
            "image_base64":      img_base64,
            "timestamp":         datetime.now().strftime("%B %d, %Y at %I:%M %p")
        })

    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({"error": f"Analysis failed: {str(e)}"}), 500


# =========================
# ENVIRONMENT PAGE
# =========================

@app.route("/environment")
def environment():
    return render_template("environment.html")


# =========================
# SENSOR DATA — ESP32 POST
# =========================

@app.route("/sensor_data", methods=["POST"])
def sensor_data():
    """
    ESP32 posts JSON here every 5 seconds:
    { "temperature": 31.2, "humidity": 74.5, "heat_index": 33.1,
      "risk_level": 1, "risk_label": "MODERATE" }
    """
    try:
        data = request.get_json(force=True)
        if not data:
            return jsonify({"error": "No JSON received"}), 400

        temp      = float(data.get("temperature", 0))
        humidity  = float(data.get("humidity", 0))
        heat_idx  = float(data.get("heat_index", temp))
        risk_lvl  = int(data.get("risk_level", 0))
        risk_lbl  = str(data.get("risk_label", "LOW RISK"))
        now_str   = datetime.now().strftime("%H:%M:%S")

        # Update latest
        latest_sensor.update({
            "temperature": round(temp, 1),
            "humidity":    round(humidity, 1),
            "heat_index":  round(heat_idx, 1),
            "risk_level":  risk_lvl,
            "risk_label":  risk_lbl,
            "timestamp":   now_str,
            "connected":   True
        })

        # Push to history
        sensor_history.append({
            "time":        now_str,
            "temperature": round(temp, 1),
            "humidity":    round(humidity, 1),
            "heat_index":  round(heat_idx, 1),
            "risk_level":  risk_lvl
        })

        print(f"[SENSOR] {now_str} | Temp: {temp}°C | Humidity: {humidity}% | Risk: {risk_lbl}")
        return jsonify({"status": "ok", "received": now_str}), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500


# =========================
# SENSOR STATE — FRONTEND GET
# =========================

@app.route("/sensor_state", methods=["GET"])
def sensor_state():
    """Frontend polls this every 5 seconds to get live readings."""

    # Determine disease risk from current conditions
    disease_risks = []
    temp     = latest_sensor.get("temperature")
    humidity = latest_sensor.get("humidity")

    if temp is not None and humidity is not None:
        disease_risks = assess_disease_risk(temp, humidity)

    return jsonify({
        **latest_sensor,
        "history":       list(sensor_history),
        "disease_risks": disease_risks
    })


def assess_disease_risk(temp, humidity):
    """
    Returns a list of diseases with their environmental risk level
    based on current temperature and humidity.
    """
    risks = []

    # Cellulitis — thrives in warm, humid environments
    risks.append({
        "disease": "Cellulitis",
        "icon": "🔴",
        "risk": "High" if (temp > 30 and humidity > 65) else
                "Moderate" if (temp > 25 and humidity > 50) else "Low",
        "reason": "Warm humid conditions favour bacterial growth on broken skin."
    })

    # Impetigo — highly contagious in heat and sweat
    risks.append({
        "disease": "Impetigo",
        "icon": "🟡",
        "risk": "High" if (temp > 32 and humidity > 70) else
                "Moderate" if (temp > 27) else "Low",
        "reason": "Heat and sweat accelerate bacterial spread between skin surfaces."
    })

    # Athlete's Foot — loves warm, moist, enclosed environments
    risks.append({
        "disease": "Athlete's Foot",
        "icon": "🟢",
        "risk": "High" if (humidity > 75 and temp > 26) else
                "Moderate" if (humidity > 60) else "Low",
        "reason": "Fungus thrives in moist, warm environments — especially footwear."
    })

    # Nail Fungus — humidity is the primary driver
    risks.append({
        "disease": "Nail Fungus",
        "icon": "🟣",
        "risk": "High" if (humidity > 78) else
                "Moderate" if (humidity > 65) else "Low",
        "reason": "Prolonged humidity softens nails, enabling fungal penetration."
    })

    # Ringworm — spreads faster in heat + humidity
    risks.append({
        "disease": "Ringworm",
        "icon": "🟠",
        "risk": "High" if (temp > 30 and humidity > 70) else
                "Moderate" if (temp > 25 and humidity > 55) else "Low",
        "reason": "Dermatophyte fungi grow rapidly in warm and moist skin conditions."
    })

    # Cutaneous Larva Migrans — linked to tropical warm-humid soil
    risks.append({
        "disease": "Cutaneous Larva Migrans",
        "icon": "🔵",
        "risk": "High" if (temp > 30 and humidity > 72) else
                "Moderate" if (temp > 27) else "Low",
        "reason": "Hookworm larvae survive longer in warm, humid sandy/soil environments."
    })

    # Chickenpox — prefers cooler temps (viral, not fungal)
    risks.append({
        "disease": "Chickenpox",
        "icon": "💙",
        "risk": "Low" if (temp > 30) else
                "Moderate" if (temp > 22) else "High",
        "reason": "Varicella virus spreads more in cooler, drier indoor environments."
    })

    # Shingles — stress + immune-linked, heat can trigger
    risks.append({
        "disease": "Shingles",
        "icon": "🔺",
        "risk": "High" if (temp > 34) else
                "Moderate" if (temp > 28) else "Low",
        "reason": "Extreme heat stresses the immune system, risking viral reactivation."
    })

    return risks


# =========================
# RUN APP
# =========================

if __name__ == "__main__":
    print(f"Current working directory: {os.getcwd()}")
    app.run(debug=True, host="0.0.0.0", port=5000)
