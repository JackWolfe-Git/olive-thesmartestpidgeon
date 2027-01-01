"""Who may use Olive. Tailscale tells us which device is calling; only approved ones get past the door.
New devices see an "ask to join" page. Refused devices see a closed door. Part of the safety side of the app."""
import json, os, pathlib, shutil, subprocess, threading, time
from settings import DATA, PORT

TAILSCALE = shutil.which("tailscale") or r"C:\Program Files\Tailscale\tailscale.exe"; HERE = {f"127.0.0.1:{PORT}", f"localhost:{PORT}"}

class Devices:
    def __init__(self, file=DATA / "devices.json"):
        self.file, self.lock, self.known, self.at, self.asking = file, threading.RLock(), {}, 0, {}
        try: self.list = json.loads(file.read_text("utf-8"))
        except (OSError, ValueError): self.list = {"allowed": {}, "refused": {}}
    def save(self): new = self.file.with_suffix(".new"); new.write_text(json.dumps(self.list, indent=1), "utf-8"); os.replace(new, self.file)
    def refresh(self, wait):
        """Asks Tailscale which device has which address."""
        if time.time() - self.at < wait: return
        r = subprocess.run([TAILSCALE, "status", "--json"], capture_output=True, text=True, encoding="utf-8", timeout=10, creationflags=subprocess.CREATE_NO_WINDOW); s = json.loads(r.stdout); known = {}
        for d in [s["Self"], *(s.get("Peer") or {}).values()]:
            for ip in d.get("TailscaleIPs") or []: known[ip] = (d["ID"], d["DNSName"].split(".")[0], d.get("UserID") == s["Self"]["UserID"])
        self.known, self.at = known, time.time()
    def check(self, headers):
        """Returns (what they may do, id, name). What: yes, ask, no or unsure."""
        came = self.came(headers)
        if not came: return ("yes", "this-pc", "this PC") if (headers.get("Host") or "") in HERE else ("no", "", "")
        with self.lock:
            try:
                self.refresh(60)
                if came[-1] not in self.known: self.refresh(3)
            except Exception as e: print("tailscale check failed:", repr(e)[:150], flush=True)
            id, name, mine = self.known.get(came[-1], ("", "", False))
            if not id: return "unsure", "", ""
            if id in self.list["allowed"]: return "yes", id, name
            return ("no" if id in self.list["refused"] or not mine else "ask"), id, name
    @staticmethod
    def came(headers): return [x.strip() for h in headers.get_all("X-Forwarded-For") or [] for x in h.split(",") if x.strip()]
    def helper(self, headers):
        """Which helper is calling, if it's one the owner has let collect tasks. That is all it may do: it stays blocked everywhere else."""
        came = self.came(headers)
        if not came: return ""
        with self.lock:
            try: self.refresh(60)
            except Exception as e: print("tailscale check failed:", repr(e)[:150], flush=True)
            id, _, mine = self.known.get(came[-1], ("", "", False)); return self.list.get("helpers", {}).get(id, "") if id and mine and id not in self.list["allowed"] else ""
    def ask(self, id, name):
        with self.lock: self.asking[id] = {"name": name, "at": time.time()}
    def filled(self):
        try: self.refresh(60)
        except Exception as e: print("tailscale check failed:", repr(e)[:150], flush=True)
    def waiting(self):
        with self.lock: self.asking = {k: v for k, v in self.asking.items() if time.time() - v["at"] < 900}; return [{"id": k, "name": v["name"]} for k, v in self.asking.items()]
    def decide(self, id, what, by):
        with self.lock:
            self.filled(); name = (self.asking.pop(id, None) or {}).get("name") or self.list["allowed"].get(id) or self.list["refused"].get(id)
            if not name or id == by: return False
            for k in ("allowed", "refused", "helpers"): self.list.setdefault(k, {}).pop(id, None)
            if what == "helper": self.list["refused"][id] = name; self.list["helpers"][id] = "muse"  # one door only
            if what in ("allow", "refuse"): self.list["allowed" if what == "allow" else "refused"][id] = name
            self.save(); return True
    def all(self, me):
        with self.lock: self.filled()
        return {"me": me, "allowed": self.list["allowed"], "refused": self.list["refused"], "helpers": self.list.get("helpers", {})}

STYLE = "<!DOCTYPE html><html lang=en><meta name=viewport content='width=device-width'><title>Olive</title><body style=\"font:1.1rem 'Courier New',monospace;background:#FFA500;padding:1.5rem;max-width:32rem\">"
JOIN = (STYLE + """<h1>Ask to join</h1><p id=p>This device isn't on Olive's list yet.</p><button style="font:inherit;padding:1rem;background:#000;color:#FFA500">ask to join</button><script>
const p=document.querySelector("p"),b=document.querySelector("button"),go=async ask=>{try{const r=await fetch("join",{method:"POST",headers:{"X-Olive":"1"},body:ask?"ask":""}),o=await r.json();if(o.state==="yes")return location.reload();if(o.state==="no"){p.textContent="This device was turned down.";b.remove();return}if(ask){p.textContent="Asked. Now open Olive on the PC, or a device you already use, and tap allow.";b.textContent="ask again"}}catch{p.textContent="I can't reach the PC. Is it awake?"}};
b.onclick=()=>go(true);setInterval(()=>go(false),4000)</script>""").encode()
SHUT = (STYLE + "<h1>Not on the list</h1><p>This device can't use Olive. That can be changed from a device that already can.</p>").encode()
UNSURE = (STYLE + "<h1>I can't tell who you are</h1><p>Tailscale on the PC didn't recognise this device. Check Tailscale is on, then reload.</p>").encode()
