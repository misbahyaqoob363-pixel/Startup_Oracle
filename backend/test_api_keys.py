# backend/test_api_keys.py
import os
import httpx
from dotenv import load_dotenv

load_dotenv()

groq_key = os.getenv("GROQ_API_KEY", "").strip()
gemini_key = os.getenv("GEMINI_API_KEY", "").strip()

print("=" * 60)
print("STARTUP ORACLE: AI API CREDENTIALS & MODEL VERIFICATION")
print("=" * 60)

# --- 1. TEST GROQ ---
print("\n[1] TESTING GROQ API...")
if not groq_key:
    print("ERROR: GROQ_API_KEY not found in backend/.env")
else:
    headers = {
        "Authorization": f"Bearer {groq_key}",
        "Content-Type": "application/json"
    }
    
    # 1A. Query available models list
    try:
        r = httpx.get("https://api.groq.com/openai/v1/models", headers=headers, timeout=10.0)
        if r.status_code == 200:
            models_data = r.json().get("data", [])
            active_ids = [m["id"] for m in models_data if "whisper" not in m["id"].lower()]
            print(f"SUCCESS: Groq authenticated. Found {len(active_ids)} chat/text models:")
            for mid in active_ids[:8]:
                print(f"   - {mid}")
            
            # 1B. Test generation with first active model
            test_model = "llama-3.1-8b-instant" if "llama-3.1-8b-instant" in active_ids else active_ids[0]
            print(f"\nTesting generation with Groq model '{test_model}'...")
            gen_payload = {
                "model": test_model,
                "messages": [
                    {"role": "system", "content": "You are a validator. Output strictly in valid json."},
                    {"role": "user", "content": "Return json: {\"status\": \"ok\", \"provider\": \"groq\"}"}
                ],
                "response_format": {"type": "json_object"}
            }
            gr = httpx.post("https://api.groq.com/openai/v1/chat/completions", headers=headers, json=gen_payload, timeout=10.0)
            if gr.status_code == 200:
                print(f"SUCCESS: Groq '{test_model}' generated valid response: {gr.json()['choices'][0]['message']['content']}")
            else:
                print(f"FAILURE on Groq generation: HTTP {gr.status_code} - {gr.text}")
        else:
            print(f"ERROR: Groq authentication failed. HTTP {r.status_code} - {r.text}")
    except Exception as e:
        print(f"ERROR: Groq connection failed: {e}")

# --- 2. TEST GEMINI ---
print("\n[2] TESTING GOOGLE GEMINI API...")
if not gemini_key:
    print("ERROR: GEMINI_API_KEY not found in backend/.env")
else:
    # 2A. Query available Gemini models list
    try:
        list_url = f"https://generativelanguage.googleapis.com/v1beta/models?key={gemini_key}"
        r = httpx.get(list_url, timeout=10.0)
        if r.status_code == 200:
            models_data = r.json().get("models", [])
            chat_models = [m["name"].replace("models/", "") for m in models_data if "generateContent" in m.get("supportedGenerationMethods", [])]
            print(f"SUCCESS: Gemini authenticated. Found {len(chat_models)} generation models:")
            for mid in chat_models[:8]:
                print(f"   - {mid}")
            
            # 2B. Test generation with first preferred active model
            preferred = ["gemini-3.5-flash-lite", "gemini-flash-latest", "gemini-2.5-flash", "gemini-2.0-flash"]
            test_gemini = next((m for m in preferred if m in chat_models), chat_models[0] if chat_models else None)
            
            if test_gemini:
                print(f"\nTesting generation with Gemini model '{test_gemini}'...")
                gen_url = f"https://generativelanguage.googleapis.com/v1beta/models/{test_gemini}:generateContent?key={gemini_key}"
                g_payload = {
                    "contents": [{"parts": [{"text": "Return strictly valid JSON: {\"status\": \"ok\", \"provider\": \"gemini\"}"}]}],
                    "generationConfig": {"temperature": 0.1, "maxOutputTokens": 100}
                }
                gr = httpx.post(gen_url, json=g_payload, timeout=10.0)
                if gr.status_code == 200:
                    resp_text = gr.json()["candidates"][0]["content"]["parts"][0]["text"]
                    print(f"SUCCESS: Gemini '{test_gemini}' generated valid response: {resp_text.strip()}")
                else:
                    print(f"FAILURE on Gemini generation: HTTP {gr.status_code} - {gr.text[:200]}")
        else:
            print(f"ERROR: Gemini authentication failed. HTTP {r.status_code} - {r.text[:200]}")
    except Exception as e:
        print(f"ERROR: Gemini connection failed: {e}")

print("\n" + "=" * 60)
print("DIAGNOSTIC COMPLETE")
print("=" * 60)