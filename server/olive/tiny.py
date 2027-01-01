"""The quick, light hearing: TinyASR, by Telegram (Apache 2.0). Runs on this PC, like the careful one.
Needs hearing/models/tinyasr with tinyasr.dll, en-es-it-pt.tzf and silero_vad.onnx. Without them, or if anything fails, Olive uses the careful hearing."""
import ctypes as C, json, pathlib, threading
import numpy as np

HOME = pathlib.Path(__file__).parent.parent / "hearing" / "models" / "tinyasr"; NEED = ("tinyasr.dll", "en-es-it-pt.tzf", "silero_vad.onnx")
there = lambda: all((HOME / n).is_file() for n in NEED)
class Tiny:
    def __init__(self): self.lock, self.lib, self.model = threading.Lock(), None, None
    def ready(self):
        if self.model: return
        P, S, N, F = C.c_void_p, C.c_char_p, C.c_size_t, C.POINTER(C.c_float); lib = C.CDLL(str(HOME / "tinyasr.dll"))
        for name, gives, takes in (("load_file", P, [S, S, S, N]), ("set_threads", None, [P, C.c_uint32]), ("file_new", P, [P, S, C.c_uint32, S, N]), ("file_push", None, [P, F, N]), ("file_finish", None, [P]), ("file_next", S, [P]), ("file_free", None, [P])):
            f = getattr(lib, "tinyasr_" + name); f.restype, f.argtypes = gives, takes
        why = C.create_string_buffer(400); m = lib.tinyasr_load_file(*(str(HOME / n).encode() for n in NEED[1:]), why, 400)
        if not m: raise RuntimeError("TinyASR didn't load: " + why.value.decode("utf-8", "replace"))
        lib.tinyasr_set_threads(m, 4); self.lib, self.model = lib, m
    def hear(self, x):
        with self.lock:
            self.ready(); x = np.ascontiguousarray(x, np.float32); why = C.create_string_buffer(400); f = self.lib.tinyasr_file_new(self.model, b"en", 0, why, 400)
            if not f: raise RuntimeError("TinyASR wouldn't start: " + why.value.decode("utf-8", "replace"))
            try:
                self.lib.tinyasr_file_push(f, x.ctypes.data_as(C.POINTER(C.c_float)), len(x)); self.lib.tinyasr_file_finish(f); words = []
                while (r := self.lib.tinyasr_file_next(f)) is not None: words += json.loads(r)
            finally: self.lib.tinyasr_file_free(f)
            return "".join(("" if w.get("join") else " ") + w["text"] for w in words).strip()
