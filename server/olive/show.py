"""Works out what goes in Olive's pop-up windows. It only ever looks things up; it can't change anything.
A request is a kind and some words: photo, wiki, web, note or choices. The answer is a plain description of a window."""
import html, ipaddress, json, pathlib, re, socket, ssl, urllib.error, urllib.parse, urllib.request
import certifi

SHELF = pathlib.Path(__file__).parent / "shelf"
AGENT = {"User-Agent": "OlivePreview/1.0 (personal link previews)", "Accept-Language": "en-GB,en"}; KINDS = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif"}

def photos():
    """Pictures Olive may show: anything dropped in olive/shelf."""
    if not SHELF.is_dir(): return {}
    return {re.sub(r"[-_]+", " ", f.stem).strip().lower(): f for f in sorted(SHELF.iterdir()) if f.suffix.lower() in KINDS}

def nearest(words, names):
    ask = set(re.findall(r"[a-z0-9]+", words.lower())); score = lambda n: (len(ask & (w := set(re.findall(r"[a-z0-9]+", n.lower())))), -len(w - ask)); best = max(names, key=score, default=None)
    return best if best and score(best)[0] else None

class Careful(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, new): public(new); return super().redirect_request(req, fp, code, msg, headers, new)
def public(url):
    """Only ordinary public web pages: never this PC, the home network or Tailscale."""
    u = urllib.parse.urlsplit(url)
    if u.scheme not in ("http", "https") or not u.hostname or u.username or u.port not in (None, 80, 443): raise ValueError("not a public web page")
    for info in socket.getaddrinfo(u.hostname, u.port or 443, type=socket.SOCK_STREAM):
        if not ipaddress.ip_address(info[4][0].split("%")[0]).is_global: raise ValueError("not a public web page")
def fetch(url, most=400_000):
    public(url)
    with urllib.request.build_opener(Careful, urllib.request.HTTPSHandler(context=ssl.create_default_context(cafile=certifi.where()))).open(urllib.request.Request(url, headers=AGENT), timeout=6) as r: return r.geturl(), r.headers, r.read(most)
short = lambda s, n: s if len(s) <= n else s[:n].rsplit(" ", 1)[0].rstrip(",.;:") + "..."

def photo(words):
    name = nearest(words, photos())
    if not name: return {"title": "No photo found", "text": f"I haven't got a photo called \"{words}\". Drop pictures into the shelf folder and I can show them."}
    return {"title": name.capitalize(), "image": "shelf?" + urllib.parse.quote(name)}
def wiki(words):
    q = urllib.parse.urlencode({"action": "query", "format": "json", "generator": "search", "gsrsearch": words, "gsrlimit": 1, "prop": "extracts|pageimages|info", "exintro": 1, "explaintext": 1, "piprop": "thumbnail", "pithumbsize": 640, "inprop": "url"})
    found = json.loads(fetch("https://en.wikipedia.org/w/api.php?" + q)[2]).get("query", {}).get("pages", {})
    if not found: return {"title": "Nothing found", "text": f"Wikipedia has nothing for \"{words}\"."}
    p = next(iter(found.values())); return {"title": p["title"], "image": p.get("thumbnail", {}).get("source"), "text": short(p.get("extract", "").strip(), 600), "link": p["fullurl"], "source": "Wikipedia"}
def web(words):
    url = words.strip().split()[0].strip("<>\"'"); url = url if re.match(r"https?://", url) else "https://" + url; host = urllib.parse.urlsplit(url).hostname
    try: final, head, body = fetch(url)
    except urllib.error.HTTPError: public(url); return {"title": host, "text": "This site doesn't allow previews, but you can open it.", "link": url, "source": host}
    page = body.decode(head.get_content_charset() or "utf-8", "replace"); tags = {}
    for tag in re.findall(r"<meta\s[^>]*>", page, re.I):
        a = {k.lower(): html.unescape(v[1:-1]) for k, v in re.findall(r"([\w:-]+)\s*=\s*(\"[^\"]*\"|'[^']*')", tag)}; key = (a.get("property") or a.get("name") or "").lower()
        if key and a.get("content"): tags.setdefault(key, a["content"].strip())
    title = re.search(r"<title[^>]*>(.*?)</title>", page, re.I | re.S); title = tags.get("og:title") or (html.unescape(title[1]).strip() if title else "") or host
    rules = (head.get("Content-Security-Policy") or "").lower(); framed = final.startswith("https:") and not head.get("X-Frame-Options") and "frame-ancestors" not in rules and "text/html" in (head.get("Content-Type") or "")
    image = urllib.parse.urljoin(final, tags["og:image"]) if tags.get("og:image") else None; out = {"title": short(re.sub(r"\s+", " ", title), 90), "link": final, "source": urllib.parse.urlsplit(final).hostname, "about": short(tags.get("og:description") or tags.get("description") or "", 400)}
    return out | ({"embed": final} if framed else {"image": image if image and image.startswith("https:") else None, "text": out["about"] or "This page can't be shown in here, but you can open it."})
def note(words): title, _, text = words.partition("|"); return {"title": short(title.strip(), 80), "text": text.replace("|", "\n").strip()} if text else {"title": "Note", "text": words.strip()}
def choices(words): q, *options = [w.strip() for w in words.split("|") if w.strip()]; return {"title": short(q, 120), "buttons": [{"label": short(o, 60), "say": o} for o in options[:6]]}

def window(request):
    """Returns (window, words for Olive about what is now on screen)."""
    kind, _, words = request.strip().partition(" "); kind = kind.lower(); words = words.strip()[:1500]; make = {"photo": photo, "wiki": wiki, "web": web, "note": note, "choices": choices}.get(kind)
    if not make or not words: return {"title": "Hmm", "text": "I'm not sure how to show that."}, "The window didn't work."
    try: w = make(words)
    except Exception as e: print("show failed:", kind, repr(e)[:200], flush=True); w = {"title": "Couldn't open that", "text": "I couldn't reach it. It may be offline, or the address may be wrong."}
    seen = w.get("about") or w.get("text") or ""; w = {k: v for k, v in w.items() if v and k != "about"}
    return w, f"{w['title']}" + (f" ({w['source']})" if w.get("source") else "") + (f": {short(seen, 500)}" if seen and kind in ("wiki", "web", "photo") else "")
