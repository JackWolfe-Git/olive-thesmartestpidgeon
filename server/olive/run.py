"""Keeps Olive running. Starts server.py, starts it again when asked, and if a changed version won't start,
puts back the last one that worked. Part of the safety side of the app."""
import os, pathlib, shutil, subprocess, sys, time, urllib.request
from settings import DATA, PORT

HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent
ROLLBACK, NOTICE, AGAIN = DATA / "rollback.txt", DATA / "notice.txt", 42
def up():
    try: return urllib.request.urlopen(f"http://127.0.0.1:{PORT}/health", timeout=2).read() == b"ok"
    except Exception: return False

if up(): sys.exit(0)
python, crashes = str(pathlib.Path(sys.executable).with_name("python.exe")), []
while True:
    with open(DATA / "olive.log", "w", encoding="utf-8") as log:
        p = subprocess.Popen([python, "-X", "utf8", str(HERE / "server.py")], cwd=ROOT, stdout=log, stderr=log, env=os.environ | {"OLIVE_KEEPER": "1"}, creationflags=subprocess.CREATE_NO_WINDOW); end = time.time() + 120; well = False
        while time.time() < end and p.poll() is None and not (well := up()): time.sleep(.5)
        if well: ROLLBACK.unlink(missing_ok=True); code = p.wait()
        else: subprocess.run(["taskkill", "/PID", str(p.pid), "/T", "/F"], capture_output=True, creationflags=subprocess.CREATE_NO_WINDOW); p.wait(); code = "never started"
    if code == AGAIN: continue
    if code == "never started" and ROLLBACK.exists():
        old = pathlib.Path(ROLLBACK.read_text("utf-8").strip()); ROLLBACK.unlink()
        for f in old.rglob("*"):
            if f.is_file(): shutil.copy2(f, ROOT / f.relative_to(old))
        NOTICE.write_text("The changed version of Olive wouldn't start, so I've gone back to the last one that worked.", "utf-8"); continue
    crashes = [t for t in crashes if time.time() - t < 600] + [time.time()]; shutil.copyfile(DATA / "olive.log", DATA / "olive-crash.log")
    if len(crashes) > 3: sys.exit(1)
    time.sleep(2)
