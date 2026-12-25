# Запасной голос без интернета и ключей: Silero v5 CIS base (лицензия MIT), дикторы uzb_saida и ru_ekaterina.
# Вход: файл JSON [{"id": "0", "text": "всё кириллицей"}], выход: папка с id.wav
import json, os, sys, wave
import torch

model_file, jobs, out, speaker = sys.argv[1:5]
torch.set_num_threads(max(1, os.cpu_count() or 1))
model = torch.package.PackageImporter(model_file).load_pickle("tts_models", "model")
model.to(torch.device("cpu"))
for job in json.load(open(jobs, encoding="utf-8")):
    audio = model.apply_tts(text=job["text"], speaker=speaker, sample_rate=48000)
    pcm = (audio.clamp(-1, 1) * 32767).short().numpy().tobytes()
    with wave.open(os.path.join(out, job["id"] + ".wav"), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(48000); w.writeframes(pcm)
print("ok")
