"""Downloads the hearing and the voices from their makers, and checks every file is exactly the one expected."""
import hashlib, pathlib, shutil, sys, urllib.request

HERE = pathlib.Path(__file__).parent; HUB = "https://huggingface.co/"
EARS = "istupakov/parakeet-tdt-0.6b-v2-onnx/resolve/13288b36e8b7a7e90d46f10cae60d9c5ec7b1d45/"
LIVE = "csukuangfj/sherpa-onnx-streaming-zipformer-en-20M-2023-02-17/resolve/d42f2d9f7ca24806fb667456a18a9f1b60f70d16/"
VOICES = "rhasspy/piper-voices/resolve/8d2c956a41f53fda9e69322732b123196795ab29/en/en_GB/"
FILES = [
    ("hearing/models/parakeet-v2/config.json", EARS + "config.json", "eaab520009b972fb278a2ecdadb80661031aac7d14cda8b23b6a89eefe1ddd1c"),
    ("hearing/models/parakeet-v2/decoder_joint-model.int8.onnx", EARS + "decoder_joint-model.int8.onnx", "097d6c656ab40d266b8030c369a4d836934cb7f3aaea7b8827a37784a1b6ee19"),
    ("hearing/models/parakeet-v2/encoder-model.int8.onnx", EARS + "encoder-model.int8.onnx", "4aa078000b297e76b2620d1d07becfb1fd612971845fd3e27fcca35e9114d89d"),
    ("hearing/models/parakeet-v2/nemo128.onnx", EARS + "nemo128.onnx", "52a876971ab68a567d3654ae5790234601146ca2808381204e00fdc5b99a3c07"),
    ("hearing/models/parakeet-v2/vocab.txt", EARS + "vocab.txt", "ec182b70dd42113aff6c5372c75cac58c952443eb22322f57bbd7f53977d497d"),
    ("hearing/models/live-words/encoder-epoch-99-avg-1.int8.onnx", LIVE + "encoder-epoch-99-avg-1.int8.onnx", "3810755ce7c3ab26b42a8bcf39d191308fa27fb0f53358823ba46141d03b7eb3"),
    ("hearing/models/live-words/decoder-epoch-99-avg-1.int8.onnx", LIVE + "decoder-epoch-99-avg-1.int8.onnx", "21e2a2acd961b3ac72f55be2f10f1a285e1b0b0ba010d7c0b6eab141411b163c"),
    ("hearing/models/live-words/joiner-epoch-99-avg-1.int8.onnx", LIVE + "joiner-epoch-99-avg-1.int8.onnx", "e085d73b593cf9b0707f370dbd656d58327d3fe36d80d849202ef81df02cb01e"),
    ("hearing/models/live-words/tokens.txt", LIVE + "tokens.txt", "49e3c2646595fd907228b3c6787069658f67b17377c60aeb8619c4551b2316fb"),
    ("voices/vctk.onnx", VOICES + "vctk/medium/en_GB-vctk-medium.onnx", "fc3d92d266b1a6c03af2a38215e0eee430ca7fb360f641d7c3dcb17c7670c0f3"),
    ("voices/vctk.onnx.json", VOICES + "vctk/medium/en_GB-vctk-medium.onnx.json", "8cc5a7678bf893c35cb6fde5d0812fb7e2b63e1eef54db250afd525277471f2d"),
    ("voices/alba.onnx", VOICES + "alba/medium/en_GB-alba-medium.onnx", "1f9da809b6da1ef4190bb5dd6cce4f4af803274539e9cf9e0693085150bac3d7"),
    ("voices/alba.onnx.json", VOICES + "alba/medium/en_GB-alba-medium.onnx.json", "ed4b1f015a8aae5eb26d4bdeed7b712c660f5698a0dd954aa6df9c8be60b900b"),
]
def right(f, want):
    if not f.is_file(): return False
    h = hashlib.sha256()
    with open(f, "rb") as r:
        while b := r.read(1 << 20): h.update(b)
    return h.hexdigest() == want
for n, (name, url, want) in enumerate(FILES, 1):
    to = HERE / name; label = f"{n} of {len(FILES)}: {to.name}"
    if right(to, want): print(label, "- already here", flush=True); continue
    print(label, "- downloading", flush=True); to.parent.mkdir(parents=True, exist_ok=True); part = to.with_name(to.name + ".part")
    try:
        with urllib.request.urlopen(HUB + url, timeout=60) as r, open(part, "wb") as w: shutil.copyfileobj(r, w, 1 << 20)
    except OSError as e: sys.exit(f"The download of {to.name} stopped: {e}. Run the setup again to carry on.")
    if not right(part, want): part.unlink(); sys.exit(f"{to.name} isn't the file it should be, so it wasn't kept.")
    part.replace(to)
print("Hearing and voices are ready.")