#!/usr/bin/env python3
"""碎碎平安 · 闯关版 · 演示片配乐（没有配音）：过年味的琵琶轮指小调，D 宫五声音阶，砸东西的声音跟着画面落点走。
numpy 离线合成，时间只读 tools/record.cjs 写的 events.json。

用法（需要 numpy，例如 ~/.venv-kokoro/bin/python3）：
    python3 tools/demo-music.py <events.json> <输出.wav>

和本仓其他演示片拉开距离（管道是手风琴圆舞曲，像素连连看是方波芯片乐，年兽是锣鼓）：这里主奏是拨弦，
- 乐器：Karplus-Strong 拨弦当琵琶，唱一条原创 D 宫五声旋律（只用 D E F# A B），长音用轮指（同音快速连拨）；
  底下一层笙一样的正弦长和弦，低音也是拨弦，落在一、三拍；关卡段二、四拍加一声轻镲。
- 132 BPM 4/4，八小节一句：D D G A D Bm G A。标题段只有长和弦和几声拨弦。
- 事件：点一下是一声高音碰铃（音高取五声音阶里的一个，听着像在旋律里），划一下是一道风声，
  按住是一条往上走的长音，松手炸开是一声闷响加一串鞭炮噼啪；清关一声小锣，最后砸碎烦心事一声大锣加长串鞭炮。
- 署名页：收在 D 和弦长音，1.8 s、2.8 s 各一声碰铃落定（盖印章、按指纹），最后 1 秒淡出。
母带：tanh 轻驱动，峰值 -3 dBFS；响度另用 ffmpeg loudnorm 单独做成 wav 再混流。
"""
import json, sys, wave
import numpy as np

ev = json.load(open(sys.argv[1], encoding="utf-8"))
OUT = sys.argv[2]
SR = 44100
T = ev["seconds"]
N = int(round(T * SR))
mix = np.zeros((N, 2))
rng = np.random.default_rng(7)
marks = ev["marks"]
sec = sorted((s["t"], s["kind"]) for s in ev["sections"])
END = next((m["t"] for m in marks if m["name"] == "endcard"), T)
FIRST_LEVEL = next((t for t, k in sec if k.startswith("level")), 0)
FINAL = next((t for t, k in sec if k == "final"), END)
BPM = 132
beat = 60 / BPM
bar = 4 * beat
hz = lambda m: 440 * 2 ** ((m - 69) / 12)

def add(sig, t0, gain=1.0, pan=0.0):
    i = int(t0 * SR)
    if i >= N or i < 0:
        return
    s = sig[: N - i]
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    mix[i:i + len(s), 0] += s * gain * l
    mix[i:i + len(s), 1] += s * gain * r

def onepole(x, fc):
    a = np.exp(-2 * np.pi * fc / SR); y = np.empty_like(x); acc = 0.0
    for i in range(len(x)):
        acc = (1 - a) * x[i] + a * acc; y[i] = acc
    return y

_ks = {}
def pluck(midi, dur, bright=3200, damp=0.9965):  # Karplus-Strong string; cached per (note, length)
    key = (midi, round(dur, 3), bright)
    if key in _ks: return _ks[key]
    f = hz(midi); p = max(2, int(round(SR / f))); n = int(dur * SR)
    buf = onepole(rng.uniform(-1, 1, p), bright); out = np.empty(n)
    for i in range(n):
        j = i % p; out[i] = buf[j]; buf[j] = damp * 0.5 * (buf[j] + buf[(j + 1) % p])
    rel = min(n, int(0.03 * SR)); out[-rel:] *= np.linspace(1, 0, rel)
    _ks[key] = out; return out

def tremolo(midi, dur, gain, t0, pan):  # 轮指: the same note plucked fast, fading in and out
    step = 1 / 16.0; k = 0
    while k * step < dur:
        env = min(1, (k + 1) / 3) * (1 - 0.35 * k * step / dur)
        add(pluck(midi, 0.22), t0 + k * step, gain * env * 0.7, pan); k += 1

def sheng(midis, dur):  # mouth-organ pad: a few sines with a slow swell
    n = int(dur * SR); t = np.arange(n) / SR; x = np.zeros(n)
    for m in midis:
        f = hz(m); x += np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t) + 0.12 * np.sin(6 * np.pi * f * t)
    e = np.minimum(1, t / 0.25) * np.minimum(1, (dur - t) / 0.3)
    return x / len(midis) * e * (1 + 0.04 * np.sin(2 * np.pi * 4.2 * t))

def bell(midi, dur=0.9):  # small bowl bell: two inharmonic partials
    n = int(dur * SR); t = np.arange(n) / SR; f = hz(midi)
    return (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t / 0.08)) * np.minimum(1, t / 0.002) * np.exp(-t / (dur * 0.35))

def noise_burst(dur, lo, hi, decay):
    n = int(dur * SR); s = rng.normal(0, 1, n); x = onepole(s, hi) - onepole(s, lo)
    return x * np.exp(-np.arange(n) / SR / decay)

def gong(dur, f0, gain):  # pitch dips a little after the strike, long shimmer
    n = int(dur * SR); t = np.arange(n) / SR; x = np.zeros(n)
    for ratio, amp, dec in ((1, 1, dur * 0.45), (1.48, 0.5, dur * 0.3), (2.03, 0.35, dur * 0.25), (2.91, 0.2, dur * 0.12)):
        f = f0 * ratio * (1 - 0.03 * np.exp(-t / 0.15)); x += amp * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / dec)
    return x * np.minimum(1, t / 0.004) * gain

def firecrackers(t0, count, span, gain):
    for k in range(count):
        tt = t0 + span * (k / count) + rng.uniform(0, span / count)
        add(noise_burst(0.05, 900, 6000, 0.008), tt, gain * rng.uniform(0.5, 1), pan=rng.uniform(-0.6, 0.6))

def in_level(t):
    for i, (t0, k) in enumerate(sec):
        t1 = sec[i + 1][0] if i + 1 < len(sec) else T
        if t0 <= t < t1: return k.startswith("level")
    return False

CH = {"D": (38, [62, 66, 69]), "G": (43, [62, 67, 71]), "A": (45, [64, 69, 73]), "Bm": (47, [62, 66, 71])}
PROG = ["D", "D", "G", "A", "D", "Bm", "G", "A"]
MEL = [[74, 76, 78, 81], [83, None, 81, 78], [78, 76, 74, 76], [78, None, None, None],
       [81, 83, 81, 78], [76, 78, 74, 71], [69, 71, 74, 76], [74, None, None, None]]
PENTA = [74, 76, 78, 81, 83, 86, 88, 90]

t = 0.0; b = 0
while t < T:
    name = PROG[b % 8] if t < END else "D"
    root, chord = CH[name]
    add(sheng(chord, bar * 1.04), t, 0.05 if FIRST_LEVEL <= t < END else 0.075, pan=-0.15)
    if t < FIRST_LEVEL or t >= END:
        if t < FIRST_LEVEL: add(pluck(root + 12, 1.2, 1500), t, 0.12, pan=-0.1)
        if t >= END: add(pluck(root + 12, 1.6, 1500), t, 0.12)
    else:
        for j in (0, 2): add(pluck(root + (0 if j == 0 else 7), beat * 1.6, 1200), t + j * beat, 0.16, pan=-0.2)
        if in_level(t):
            for j in (1, 3): add(noise_burst(0.12, 4000, 9000, 0.03), t + j * beat, 0.05, pan=0.25)
        row = MEL[b % 8]
        for j, m in enumerate(row):
            if m is None: continue
            tt = t + j * beat
            if tt >= END: continue
            ln = 1
            while j + ln < 4 and row[j + ln] is None: ln += 1
            if ln >= 2: tremolo(m, beat * ln * 0.92, 0.11, tt, 0.15)
            else: add(pluck(m, beat * 1.2), tt, 0.13, pan=0.15)
    t += bar; b += 1

hold_at = None; ti = 0
for m in marks:
    nm, tt = m["name"], m["t"]
    if nm == "tap":  # a high bell on a note of the scale, so a run of taps sounds like part of the tune
        add(bell(PENTA[(ti * 3) % len(PENTA)], 0.5), tt, 0.045, pan=rng.uniform(-0.3, 0.3)); ti += 1
    elif nm == "swipe":
        n = int(0.32 * SR); x = noise_burst(0.32, 500, 5000, 0.2); x *= np.sin(np.pi * np.arange(n) / n)
        add(x, tt, 0.16, pan=0.0)
    elif nm == "hold":
        hold_at = tt
    elif nm == "blast":
        if hold_at is not None:  # a rising tone under the held finger
            d = tt - hold_at; n = int(d * SR); x = np.arange(n) / SR
            f = 330 + 330 * x / max(d, 1e-3); add(np.sin(2 * np.pi * np.cumsum(f) / SR) * (x / max(d, 1e-3)) * 0.6, hold_at, 0.07)
        n = int(0.5 * SR); x = np.arange(n) / SR
        add(np.sin(2 * np.pi * (70 + 50 * np.exp(-x / 0.05)) * x) * np.exp(-x / 0.12), tt, 0.32)
        firecrackers(tt + 0.03, 9, 0.5, 0.07); hold_at = None
    elif nm == "clear":
        if tt >= FINAL - 1.5:  # the worry slip: big gong and a long string of firecrackers
            hit = max((q["t"] for q in marks if q["name"] == "blast" and q["t"] <= tt), default=tt)  # the moment it shatters
            add(gong(3.8, 110, 1), hit, 0.18); firecrackers(hit, 46, 2.6, 0.09)
        else:
            add(gong(1.8, 220, 1), tt, 0.1); firecrackers(tt, 10, 0.5, 0.05)
    elif nm == "button":
        n = int(0.03 * SR); add(onepole(rng.normal(0, 1, n), 3000) * np.exp(-np.arange(n) / SR / 0.006), tt, 0.1)
    elif nm == "play-here":  # the where-to-play card: three rising bells
        for k, mm in enumerate((74, 78, 81)): add(bell(mm + 12, 1.0), tt + 0.12 * k, 0.07, pan=0.1)
    elif nm == "key":
        add(bell(86, 0.3), tt, 0.035)

for d, mm in ((1.8, 81), (2.8, 86)):  # end card: stamp and fingerprint settle on two soft bells
    add(bell(mm, 1.4), END + d, 0.08, pan=0.1)

f = int(1.0 * SR); mix[-f:] *= np.linspace(1, 0, f)[:, None]
mix = np.tanh(mix * 1.3)
mix *= 10 ** (-3 / 20) / max(1e-9, np.abs(mix).max())
with wave.open(OUT, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype("<i2").tobytes())
print(OUT, round(T, 2), "s")
