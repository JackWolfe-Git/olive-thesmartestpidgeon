package app.olive;

import android.accessibilityservice.AccessibilityService;
import android.animation.ValueAnimator;
import android.app.KeyguardManager;
import android.content.*;
import android.content.res.Configuration;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.hardware.*;
import android.hardware.HardwareBuffer;
import android.os.*;
import android.view.*;
import android.view.accessibility.AccessibilityEvent;
import android.widget.*;
import java.io.ByteArrayOutputStream;
import java.util.*;
import org.json.*;

/**
 * The flock that stays on screen when you leave the app. Olive is always there; another bird flies in only while its helper
 * is busy or needs you. Everything is small: a bird, a few buttons beside it, and a bubble or little window when you ask.
 * A picture of the screen is taken only when you tap for one, and you see it before it goes anywhere. No bird looks at
 * what's on your screen. Dismissed, nothing is shown and no pictures can be taken until you bring Olive back.
 */
public class Bird extends AccessibilityService {
  static Bird now;
  private static final int ORANGE = 0xFFFFA500, WATCH = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN;
  private final Handler hand = new Handler(Looper.getMainLooper());
  private final Random luck = new Random();
  private WindowManager wm;
  private View panel, bin, halo;
  private String askFor = ""; // which question the little yes and no are about, so a yes can never land on another one
  private String rec = ""; // whether the microphone is on, paused or off
  private long recSince;
  private Pet olive;
  private final Map<String, Pet> flock = new LinkedHashMap<>();
  private final Map<String, String> shooed = new HashMap<>(); // bird -> what it was doing when you sent it away
  private boolean busy, scattered, oliveAway; // oliveAway: just Olive was sent off
  private final BroadcastReceiver lock = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) { if (Intent.ACTION_SCREEN_OFF.equals(i.getAction())) clear(); else look(); } };

  /** One bird on the screen. */
  private class Pet {
    String id, name, key = "", state = "";
    int dir;
    FrameLayout view;
    ImageView image;
    TextView tag;
    WindowManager.LayoutParams at;
    ValueAnimator flying;
    JSONObject data;
    int toX, toY; // where it's heading, or standing
    long invited; // called over by you, so it stays a while with nothing to do
    final Runnable hush = () -> { if (tag != null) tag.setVisibility(View.GONE); };
  }

  // ---------- whether they're allowed to be out ----------
  static SharedPreferences saved(Context c) { return c.getSharedPreferences("olive", MODE_PRIVATE); }
  static boolean wanted(Context c) { return saved(c).getBoolean("bird", true); }
  static void want(Context c, boolean yes) { saved(c).edit().putBoolean("bird", yes).apply(); if (now != null) { if (yes) now.everyone(); now.look(); } }
  private void everyone() { scattered = false; oliveAway = false; shooed.clear(); }
  static void check() { if (now != null) now.look(); }
  private boolean locked() { return getSystemService(KeyguardManager.class).isKeyguardLocked(); }
  private boolean allowed() { return wanted(this) && !locked() && !MainActivity.front && !saved(this).getString("address", "").isEmpty(); }
  private void look() {
    if (MainActivity.front) everyone(); // opening Olive calls everyone back
    if (!allowed() || scattered) { clear(); return; }
    if (olive == null && !oliveAway && !busy && panel == null) { olive = hatch("olive", "Olive", R.drawable.icon_front, 1); if (olive != null) { Point at = spot(olive, homeX(), homeY()); flyIn(olive, at.x, at.y); } }
    hand.post(tick);
  }

  @Override protected void onServiceConnected() {
    now = this; wm = getSystemService(WindowManager.class); IntentFilter f = new IntentFilter(Intent.ACTION_SCREEN_OFF); f.addAction(Intent.ACTION_USER_PRESENT);
    if (Build.VERSION.SDK_INT >= 33) registerReceiver(lock, f, RECEIVER_NOT_EXPORTED); else registerReceiver(lock, f); look(); hand.post(tick); hand.postDelayed(idle, 4000);
  }
  @Override public void onAccessibilityEvent(AccessibilityEvent e) { }
  @Override public void onInterrupt() { }
  @Override public boolean onUnbind(Intent i) { gone(); return super.onUnbind(i); }
  @Override public void onDestroy() { gone(); super.onDestroy(); }
  private void gone() { if (now != this) return; now = null; hand.removeCallbacksAndMessages(null); clear(); try { unregisterReceiver(lock); } catch (IllegalArgumentException e) { } }
  @Override public void onConfigurationChanged(Configuration c) { super.onConfigurationChanged(c); if (olive != null || !flock.isEmpty()) { clear(); look(); } }

  // ---------- drawing ----------
  private int dp(float n) { return Math.round(n * getResources().getDisplayMetrics().density); }
  private Point size() { Point p = new Point(); wm.getDefaultDisplay().getRealSize(p); return p; }
  private WindowManager.LayoutParams box(int w, int h, int flags) { WindowManager.LayoutParams p = new WindowManager.LayoutParams(w, h, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, flags, PixelFormat.TRANSLUCENT); p.gravity = Gravity.TOP | Gravity.START; return p; }
  private GradientDrawable shape(int fill, int edge, int width, float corner) { GradientDrawable g = new GradientDrawable(); g.setCornerRadius(corner); g.setColor(fill); g.setStroke(width, edge); return g; }
  private void drop(View v) { if (v != null) try { wm.removeViewImmediate(v); } catch (IllegalArgumentException e) { } }
  private boolean add(View v, WindowManager.LayoutParams p) { try { wm.addView(v, p); return true; } catch (RuntimeException e) { return false; } }
  private void move(View v, WindowManager.LayoutParams p) { try { wm.updateViewLayout(v, p); } catch (IllegalArgumentException e) { } }
  private int clamp(int n, int most) { return Math.max(0, Math.min(n, most)); }
  private void say(String s) { Toast.makeText(this, s, Toast.LENGTH_LONG).show(); }
  private TextView text(String s, float size, boolean bold) { TextView t = new TextView(this); t.setText(s); t.setTextSize(size); t.setTextColor(Color.BLACK); t.setTypeface(Typeface.MONOSPACE, bold ? Typeface.BOLD : Typeface.NORMAL); t.setPadding(0, dp(3), 0, dp(5)); return t; }
  private Button button(String s, boolean main, Runnable run) {
    Button b = new Button(this); b.setText(s); b.setAllCaps(false); b.setTextSize(15); b.setTypeface(Typeface.MONOSPACE, Typeface.BOLD); b.setTextColor(main ? ORANGE : Color.BLACK); b.setBackground(shape(main ? Color.BLACK : Color.WHITE, Color.BLACK, dp(2), dp(22))); b.setStateListAnimator(null);
    b.setMinWidth(0); b.setMinimumWidth(0); b.setPadding(dp(14), dp(4), dp(14), dp(4)); b.setMinHeight(dp(46));
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-2, -2); p.leftMargin = dp(3); p.rightMargin = dp(3); p.topMargin = dp(6); b.setLayoutParams(p); final long born = SystemClock.uptimeMillis();
    b.setOnClickListener(v -> { if (SystemClock.uptimeMillis() - born > 600) run.run(); }); return b; // not the tail of another tap
  }

  // ---------- birds ----------
  private int birdWide(String id) { return dp(id.equals("goose") ? 96 : 92); }
  private Pet hatch(String id, String name, int picture, int dir) {
    Pet p = new Pet(); p.id = id; p.name = name; p.dir = dir; int w = birdWide(id);
    p.view = new FrameLayout(this); p.view.setContentDescription(name + ". Tap for more, or drag to the bottom to send away.");
    p.image = new ImageView(this); p.image.setImageResource(picture);
    FrameLayout room = new FrameLayout(this); int drawn = id.equals("olive") ? dp(164) : w; // Olive's picture has space round it
    room.addView(p.image, new FrameLayout.LayoutParams(drawn, drawn, Gravity.CENTER)); p.view.addView(room, new FrameLayout.LayoutParams(w, w, Gravity.BOTTOM));
    p.tag = text("", 12, true); p.tag.setBackground(shape(Color.WHITE, Color.BLACK, dp(2), dp(10))); p.tag.setPadding(dp(6), dp(2), dp(6), dp(2)); p.tag.setMaxLines(2); p.tag.setVisibility(View.GONE);
    p.view.addView(p.tag, new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.CENTER_HORIZONTAL));
    p.at = box(w, w + dp(34), WATCH); p.at.x = size().x; p.at.y = homeY(); p.toX = p.at.x; p.toY = p.at.y;
    p.view.setOnClickListener(v -> tapped(p)); p.view.setOnTouchListener(new Drag(p)); return add(p.view, p.at) ? p : null;
  }
  private int homeX() { return saved(this).getBoolean("birdLeft", false) ? 0 : size().x - birdWide("olive"); }
  private int homeY() { return clamp(Math.round(saved(this).getFloat("birdHeight", .35f) * size().y), size().y - dp(260)); }
  /** The free place nearest the one wanted, so no bird ever stands on another. Down either side first, then the middle. */
  private Point spot(Pet who, int x, int y) {
    Point s = size(); int w = birdWide(who.id), h = w + dp(34), far = s.x - w; List<Pet> others = new ArrayList<>(flock.values()); if (olive != null) others.add(olive); others.remove(who);
    Point best = new Point(clamp(x, far), clamp(y, s.y - h)); double least = Double.MAX_VALUE;
    for (int cx : new int[]{clamp(x, far), x < s.x / 2 ? 0 : far, x < s.x / 2 ? far : 0, far / 2}) for (int n = -8; n <= 8; n++) {
      int cy = y + n * (h + dp(4)) / 2; if (cy < dp(40) || cy > s.y - h - dp(60)) continue;
      boolean free = true; for (Pet o : others) if (Math.abs(o.toX - cx) < (w + birdWide(o.id)) / 2 && Math.abs(o.toY - cy) < h) { free = false; break; }
      double d = Math.hypot(cx - x, cy - y) + (cx == far / 2 ? s.x : 0); if (free && d < least) { least = d; best = new Point(cx, cy); }
    }
    return best;
  }
  private void face(Pet p) { boolean left = p.at.x + birdWide(p.id) / 2 < size().x / 2; p.image.setScaleX((left ? 1 : -1) * p.dir); } // looking into the screen
  /** An arc from wherever it is to where it's going, flapping on the way. */
  private void fly(Pet p, int toX, int toY, Runnable then) {
    if (p.flying != null) p.flying.cancel(); final int x = p.at.x, y = p.at.y; p.toX = toX; p.toY = toY; p.image.setScaleX((toX < x ? -1 : 1) * p.dir);
    ValueAnimator a = p.flying = ValueAnimator.ofFloat(0, 1); a.setDuration(650);
    a.addUpdateListener(v -> { float f = (float) v.getAnimatedValue(); p.at.x = x + Math.round((toX - x) * f); p.at.y = y + Math.round((toY - y) * f - (float) Math.sin(f * Math.PI) * dp(90)); p.image.setScaleY(1 - .22f * Math.abs((float) Math.sin(f * Math.PI * 5))); move(p.view, p.at); follow();
      if (f >= 1) { p.image.setScaleY(1); face(p); if (then != null) then.run(); else hop(p, 1); } });
    a.start();
  }
  private void flyIn(Pet p, int x, int y) { p.at.x = x < size().x / 2 ? -birdWide(p.id) : size().x; p.at.y = Math.max(0, y - dp(80)); fly(p, x, y, null); }
  private void hop(Pet p, int times) { if (times <= 0 || p.image == null) return; p.image.animate().translationY(-dp(16)).rotation(p.image.getScaleX() * -7).setDuration(140).withEndAction(() -> p.image.animate().translationY(0).rotation(0).setDuration(150).withEndAction(() -> hop(p, times - 1)).start()).start(); }
  private void peck(Pet p) { p.image.animate().rotation(p.image.getScaleX() * p.dir * 12).setDuration(220).withEndAction(() -> p.image.animate().rotation(0).setDuration(260).start()).start(); }
  /** Small signs of life, not too often. One that needs you hops; one at work pecks. */
  private final Runnable idle = new Runnable() { @Override public void run() {
    for (Pet p : flock.values()) { if (p.state.equals("working")) peck(p); }
    if (olive != null && luck.nextInt(4) == 0) { if (luck.nextBoolean()) hop(olive, 1); else peck(olive); }
    hand.postDelayed(this, 3500 + luck.nextInt(2500));
  } };
  /** One that needs you keeps jumping, with its label up, until it's answered or sent away. */
  private final Runnable jump = new Runnable() { @Override public void run() {
    hand.removeCallbacks(this); boolean any = false;
    for (Pet p : flock.values()) if (p.state.equals("needs")) { any = true; if (p.flying == null || !p.flying.isRunning()) hop(p, 3); }
    if (any) hand.postDelayed(this, 1600);
  } };
  private void tell(Pet p, String line) { p.tag.setText(line); p.tag.setVisibility(line.isEmpty() ? View.GONE : View.VISIBLE); hand.removeCallbacks(p.hush); hand.postDelayed(p.hush, 5000); }
  private void leave(Pet p, boolean flap) {
    if (p == null) return; if (askFor.startsWith(p.id + " ")) closeHalo(); hand.removeCallbacks(p.hush); if (p.flying != null) p.flying.cancel();
    if (!flap) { drop(p.view); return; }
    p.view.setOnTouchListener(null); p.view.setOnClickListener(null); p.tag.setVisibility(View.GONE); fly(p, p.at.x < size().x / 2 ? -birdWide(p.id) * 2 : size().x + birdWide(p.id), Math.max(0, p.at.y - dp(200)), () -> drop(p.view));
  }

  private void clear() { closePanel(); closeHalo(); closeBubble(); closeWindows(); closeNote(); unsubtitle();drop(bin); bin = null; leave(olive, false); olive = null; for (Pet p : flock.values()) leave(p, false); flock.clear(); listenForShakes(false); }
  /** Everyone off, at once. They stay away until you next open Olive, though you're still told if Claude Code needs you. */
  private void scatter() {
    if (scattered || (olive == null && flock.isEmpty())) return; scattered = true; closePanel(); closeHalo(); closeBubble(); closeWindows(); closeNote(); unsubtitle();drop(bin); bin = null;
    leave(olive, true); olive = null; for (Pet p : flock.values()) leave(p, true); flock.clear(); listenForShakes(false); say("Shooed. Open Olive to call the birds back.");
  }

  // shaking the phone scatters them. Only listened for while a bird is out
  private boolean feeling;
  private long jolted; private int jolts;
  private final SensorEventListener shakes = new SensorEventListener() {
    @Override public void onSensorChanged(SensorEvent e) {
      double g = Math.sqrt(e.values[0] * e.values[0] + e.values[1] * e.values[1] + e.values[2] * e.values[2]) / SensorManager.GRAVITY_EARTH; if (g < 2.4) return;
      long t = SystemClock.uptimeMillis(); if (t - jolted < 120) return; jolts = t - jolted < 600 ? jolts + 1 : 1; jolted = t; if (jolts >= 3) { jolts = 0; scatter(); }
    }
    @Override public void onAccuracyChanged(Sensor s, int a) { }
  };
  private void listenForShakes(boolean on) {
    if (on == feeling) return; SensorManager m = getSystemService(SensorManager.class); Sensor s = m.getDefaultSensor(Sensor.TYPE_ACCELEROMETER); if (s == null) return;
    feeling = on; if (on) m.registerListener(shakes, s, SensorManager.SENSOR_DELAY_UI); else m.unregisterListener(shakes);
  }

  /** A short touch is a tap. Moving it drags the bird, and the bottom middle of the screen sends it away. */
  private class Drag implements View.OnTouchListener {
    private final Pet p; private float x, y; private int fromX, fromY; private boolean moving;
    Drag(Pet pet) { p = pet; }
    private boolean overBin(MotionEvent e) { Point s = size(); return e.getRawY() > s.y - dp(170) && Math.abs(e.getRawX() - s.x / 2f) < dp(90); }
    @Override public boolean onTouch(View v, MotionEvent e) {
      Point s = size(); int w = v.getWidth(), h = v.getHeight();
      switch (e.getActionMasked()) {
        case MotionEvent.ACTION_DOWN: x = e.getRawX(); y = e.getRawY(); fromX = p.at.x; fromY = p.at.y; moving = false; return true;
        case MotionEvent.ACTION_MOVE:
          if (!moving && Math.hypot(e.getRawX() - x, e.getRawY() - y) < ViewConfiguration.get(Bird.this).getScaledTouchSlop() * 1.5) return true;
          if (!moving) { moving = true; closeHalo(); showBin(); }
          p.at.x = clamp(fromX + Math.round(e.getRawX() - x), s.x - w); p.at.y = clamp(fromY + Math.round(e.getRawY() - y), s.y - h); p.toX = p.at.x; p.toY = p.at.y; move(v, p.at); follow();
          if (bin != null) { bin.setScaleX(overBin(e) ? 1f : .8f); bin.setScaleY(overBin(e) ? 1f : .8f); } return true;
        case MotionEvent.ACTION_UP:
          if (!moving) { v.performClick(); return true; }
          drop(bin); bin = null; if (overBin(e)) { away(p); return true; } settle(s, w); return true;
        case MotionEvent.ACTION_CANCEL: drop(bin); bin = null; if (moving) settle(s, w); return true;
      }
      return false;
    }
    private void settle(Point s, int w) {
      boolean left = p.at.x + w / 2 < s.x / 2; Point to = spot(p, left ? 0 : s.x - w, p.at.y); left = to.x + w / 2 < s.x / 2; p.at.x = p.toX = to.x; p.at.y = p.toY = to.y; move(p.view, p.at); face(p); hop(p, 1); follow(); // dropped on another bird, it shuffles off it
      if (p == olive) saved(Bird.this).edit().putBoolean("birdLeft", left).putFloat("birdHeight", p.at.y / (float) s.y).apply();
    }
  }
  /** Sends off the one bird you picked, and nobody else. Nothing here touches the microphone. */
  private void away(Pet p) {
    if (p == olive) { dismissOlive(); return; }
    if (p.id.equals("mabel")) closeNote(); if (subOf == p) unsubtitle(); shooed.put(p.id, p.key); flock.remove(p.id); leave(p, true); closeWindow(p.id);
  }
  private static String first(Pet p) { return p.id.equals("mabel") ? "Mabel" : p.name; }
  private void showBin() {
    Point s = size(); int d = dp(96); TextView t = text("away", 14, true); t.setGravity(Gravity.CENTER); t.setTextColor(ORANGE); t.setPadding(0, 0, 0, 0); t.setBackground(shape(Color.BLACK, ORANGE, dp(2), d)); t.setScaleX(.8f); t.setScaleY(.8f);
    WindowManager.LayoutParams p = box(d, d, WATCH | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE); p.x = (s.x - d) / 2; p.y = s.y - d - dp(60);
    if (add(t, p)) bin = t;
  }
  private void dismissOlive() {
    if (olive == null) return; oliveAway = true; closeHalo(); closeBubble(); unsubtitle(); leave(olive, true); olive = null; if (flock.isEmpty()) listenForShakes(false);
    say((rec.isEmpty() ? "" : "Still recording. ") + "Open Olive to bring Olive back.");
  }

  private void tapped(Pet p) {
    hop(p, 1);
    if (p != olive) { if (wins.containsKey(p.id)) closeWindow(p.id); else if (p.state.equals("needs") && p.data != null && p.data.optJSONObject("quick") != null) openAsk(p); else if (p.id.equals("mabel")) { if (askFor.startsWith("mabel ")) closeHalo(); else openRoutes(p); } else openWindow(p); return; }
    if (halo != null && askFor.isEmpty()) closeHalo(); else if (bubble != null) closeBubble(); else if (SystemClock.uptimeMillis() - folded > 500) openHalo();
  }

  /** Something needs your yes: one line saying what, and three small buttons beside the bird. "?" shows the whole thing. */
  private void openAsk(Pet p) {
    closeHalo(); JSONObject q = p.data.optJSONObject("quick"); final String yes = q.optString("yes"), no = q.optString("no"); Point s = size(); int w = Math.min(dp(250), s.x - dp(20));
    LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setPadding(dp(10), dp(6), dp(10), dp(8)); l.setBackground(shape(ORANGE, Color.BLACK, dp(2), dp(16)));
    TextView what = text(q.optString("line"), 13, true); what.setMaxLines(6); what.setEllipsize(android.text.TextUtils.TruncateAt.END); l.addView(what);
    LinearLayout three = new LinearLayout(this); three.setGravity(Gravity.CENTER);
    if (!yes.isEmpty()) three.addView(button("yes", true, () -> answer(yes)));
    if (!no.isEmpty()) three.addView(button("no", false, () -> answer(no)));
    three.addView(button("?", false, () -> { closeHalo(); openWindow(p); })); l.addView(three);
    WindowManager.LayoutParams at = box(w, -2, WATCH | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH); at.x = clamp(p.at.x + birdWide(p.id) / 2 < s.x / 2 ? p.at.x : p.at.x + birdWide(p.id) - w, s.x - w);
    int below = p.at.y + birdWide(p.id) + dp(34); at.y = below < s.y - dp(260) ? below : Math.max(0, p.at.y - dp(200));
    l.setOnTouchListener((v, e) -> { if (e.getActionMasked() == MotionEvent.ACTION_OUTSIDE) closeHalo(); return false; });
    if (add(l, at)) { halo = l; askFor = p.id + " " + p.key; hand.postDelayed(foldAway, 20000); }
  }
  private void answer(String key) { closeHalo(); MainActivity.page("phoneAct(" + JSONObject.quote(key) + ")", null); }

  // ---------- straight to Mabel: three set routes, in your own words ----------
  /** She's only about while she has work, so Olive's button calls her over. */
  private void callMabel() {
    closeHalo(); if (!MainActivity.ready()) { go(""); return; }
    shooed.remove("mabel"); Pet p = flock.get("mabel"); if (p != null) { p.invited = SystemClock.uptimeMillis() + 30000; openRoutes(p); return; }
    p = hatch("mabel", "Mabel Marple", R.drawable.float_marple, -1); if (p == null) return; p.invited = SystemClock.uptimeMillis() + 30000;
    Point at = spot(p, olive == null ? 0 : olive.toX, olive == null ? homeY() : olive.toY + dp(130)); flock.put("mabel", p); final Pet here = p; p.at.x = at.x < size().x / 2 ? -birdWide("mabel") : size().x; p.at.y = at.y; fly(p, at.x, at.y, () -> openRoutes(here));
  }
  private void openRoutes(Pet p) {
    closeHalo(); closeNote(); Point s = size(); int w = dp(210);
    LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setGravity(Gravity.CENTER_HORIZONTAL);
    l.addView(button("tweak the app", true, () -> openNote("olive", "What should change?")));
    l.addView(button("fix the website", true, () -> openNote("site", "What needs fixing on the site?")));
    l.addView(button("look this up", true, () -> openNote("research", "What should Mabel find out?")));
    if (p.data != null) l.addView(button("her work", false, () -> openWindow(p)));
    l.addView(button("dismiss " + first(p), false, () -> away(p)));
    WindowManager.LayoutParams at = box(w, -2, WATCH | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH); at.x = clamp(p.toX + birdWide(p.id) / 2 < s.x / 2 ? p.toX + birdWide(p.id) : p.toX - w, s.x - w); at.y = clamp(p.toY - dp(40), s.y - dp(360));
    l.setOnTouchListener((v, e) -> { if (e.getActionMasked() == MotionEvent.ACTION_OUTSIDE) closeHalo(); return false; });
    if (add(l, at)) { halo = l; askFor = p.id + " routes"; hand.postDelayed(foldAway, 15000); }
  }
  private View note;
  private WindowManager.LayoutParams noteAt;
  private EditText noteEntry;
  private void closeNote() { if (note == null) return; keyboard(note, noteAt, noteEntry, false); drop(note); note = null; }
  private void openNote(final String kind, String hint) {
    closeHalo(); closeNote(); Point s = size();
    LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setPadding(dp(12), dp(6), dp(12), dp(10)); l.setBackground(shape(ORANGE, Color.BLACK, dp(2), dp(18)));
    l.addView(text("To Mabel: " + hint, 15, true)); noteEntry = field("your words, as they are"); noteEntry.setMaxLines(5); l.addView(noteEntry, new LinearLayout.LayoutParams(-1, -2));
    noteEntry.setOnTouchListener((v, e) -> { if (e.getActionMasked() == MotionEvent.ACTION_UP && (noteAt.flags & WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE) != 0) keyboard(note, noteAt, noteEntry, true); return false; });
    LinearLayout row = new LinearLayout(this); row.setGravity(Gravity.END);
    row.addView(button("close", false, this::closeNote));
    if (kind.equals("olive") && Build.VERSION.SDK_INT >= 30) row.addView(button("screenshot", false, () -> { MainActivity.page("window.mabelWaiting = true; keep.set('mabel-olive', " + JSONObject.quote(noteEntry.getText().toString()) + ")", null); closeNote(); shoot(); }));
    row.addView(button("send", true, () -> { String t = noteEntry.getText().toString().trim(); if (t.isEmpty()) return; closeNote(); MainActivity.page("phoneMabel('" + kind + "', " + JSONObject.quote(t) + ")", null); say("Sent to Mabel."); })); l.addView(row);
    note = backable(l, this::closeNote); noteAt = box(s.x - dp(20), -2, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL); noteAt.x = dp(10); noteAt.y = dp(60);
    if (!add(note, noteAt)) { note = null; return; } hand.postDelayed(() -> { if (note != null) keyboard(note, noteAt, noteEntry, true); }, 250);
  }

  // ---------- subtitles: what's being said to you, over the head of whoever's saying it ----------
  private TextView sub;
  private WindowManager.LayoutParams subAt;
  private Pet subOf;
  private void unsubtitle() { drop(sub); sub = null; subOf = null; }
  private void subtitle(JSONObject o, String yours) { // yours: your own words as they arrive, over Olive, when nobody's talking back
    boolean me = o == null && !yours.isEmpty();
    if (me && yours.length() > 110) { int from = yours.indexOf(' ', yours.length() - 110); yours = "…" + yours.substring(from < 0 ? yours.length() - 110 : from); } // the newest words
    String who = me ? "olive" : o == null ? "" : o.optString("who"), line = me ? yours : o == null ? "" : o.optString("text").trim(); Pet p = who.equals("olive") ? olive : flock.get(who); if (p == null && !who.isEmpty()) p = olive;
    if (p == null || line.isEmpty() || bubble != null || wins.containsKey(p.id)) { unsubtitle(); return; } // its box says it instead
    if (sub == null) {
      sub = text("", 13, true); sub.setMaxLines(4); sub.setEllipsize(android.text.TextUtils.TruncateAt.END); sub.setGravity(Gravity.CENTER); sub.setPadding(dp(8), dp(4), dp(8), dp(4)); sub.setTextColor(Color.WHITE); sub.setBackground(shape(0xEE000000, ORANGE, dp(1), dp(10)));
      subAt = box(dp(230), -2, WATCH | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE); if (!add(sub, subAt)) { sub = null; return; }
    }
    sub.setTextColor(me ? Color.BLACK : Color.WHITE); sub.setBackground(shape(me ? Color.WHITE : 0xEE000000, me ? 0xFFB3140A : ORANGE, dp(1), dp(10))); // yours are white, theirs black
    subOf = p; if (!line.contentEquals(sub.getText())) sub.setText(line); follow();
  }
  /** Keeps the subtitle above its bird's head, or under it when there's no room above. */
  private void follow() {
    if (sub == null || subOf == null) return; Point s = size(); int w = dp(230), bird = birdWide(subOf.id);
    sub.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED)); int h = sub.getMeasuredHeight();
    int y = subOf.at.y + (lit && subOf == olive ? 0 : dp(34)) - h; /* clear of the "recording" label */ subAt.x = clamp(subOf.at.x + bird / 2 - w / 2, s.x - w); subAt.y = y < dp(30) ? subOf.at.y + bird + dp(36) : y; move(sub, subAt);
  }

  // ---------- the small buttons beside Olive ----------
  private final Runnable foldAway = this::closeHalo;
  private long folded; // touching Olive counts as a touch outside the buttons first, so that mustn't reopen them
  private void closeHalo() { hand.removeCallbacks(foldAway); if (halo != null && askFor.isEmpty()) folded = SystemClock.uptimeMillis(); drop(halo); halo = null; askFor = ""; }
  private void openHalo() {
    closeHalo(); if (olive == null) return; Point s = size(); boolean left = olive.at.x + birdWide("olive") / 2 < s.x / 2;
    LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setGravity(left ? Gravity.START : Gravity.END);
    if (!rec.isEmpty()) l.addView(button("I'm done", true, () -> { closeHalo(); MainActivity.page("typeof finish === 'function' && (poem ? poem.finish?.() : finish())", null); })); // sends what you've said
    l.addView(button("talk", true, () -> openBubble(false))); l.addView(button("type", false, () -> openBubble(true)));
    if (Build.VERSION.SDK_INT >= 30) l.addView(button("screenshot", false, this::shoot));
    l.addView(button("Mabel", false, this::callMabel)); l.addView(button("open app", false, () -> go(""))); l.addView(button("shoo all birds", false, this::scatter)); l.addView(button("dismiss Olive", false, this::dismissOlive));
    WindowManager.LayoutParams p = box(dp(150), -2, WATCH | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH); p.x = clamp(left ? olive.at.x + birdWide("olive") : olive.at.x - dp(150), s.x - dp(150)); p.y = clamp(olive.at.y - dp(60), s.y - dp(rec.isEmpty() ? 430 : 480));
    l.setOnTouchListener((v, e) -> { if (e.getActionMasked() == MotionEvent.ACTION_OUTSIDE) closeHalo(); return false; });
    if (add(l, p)) { halo = l; hand.postDelayed(foldAway, 7000); }
  }

  // ---------- Olive's speech bubble: talking and typing over whatever you're doing ----------
  private View bubble;
  private WindowManager.LayoutParams bubbleAt;
  private TextView heard, told, before, light;
  private ScrollView beforeBox;
  private LinearLayout row, line;
  private EditText entry;
  private String buttons = "", asked = "";

  private FrameLayout backable(View inside, Runnable away) {
    FrameLayout all = new FrameLayout(this) { @Override public boolean dispatchKeyEvent(KeyEvent e) { if (e.getKeyCode() == KeyEvent.KEYCODE_BACK) { if (e.getAction() == KeyEvent.ACTION_UP) away.run(); return true; } return super.dispatchKeyEvent(e); } };
    all.addView(inside); return all;
  }
  private EditText field(String hint) {
    EditText e = new EditText(this); e.setHint(hint); e.setTextSize(15); e.setMaxLines(3); e.setTextColor(Color.BLACK); e.setHintTextColor(0xFF666666); e.setBackground(shape(Color.WHITE, Color.BLACK, dp(1), dp(10))); e.setPadding(dp(10), dp(8), dp(10), dp(8)); return e;
  }
  /** A window only takes the keyboard while you're typing in it, so the app underneath keeps working. */
  private void keyboard(View window, WindowManager.LayoutParams at, EditText e, boolean on) {
    if (window == null) return; android.view.inputmethod.InputMethodManager k = getSystemService(android.view.inputmethod.InputMethodManager.class);
    if (on) { at.flags &= ~WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE; at.gravity = Gravity.TOP | Gravity.START; at.y = dp(36); } else { k.hideSoftInputFromWindow(e.getWindowToken(), 0); at.flags |= WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE; }
    move(window, at); if (on) hand.postDelayed(() -> { e.requestFocus(); k.showSoftInput(e, 0); }, 200);
  }
  private void openBubble(boolean typing) {
    closeHalo(); closeBubble(); unsubtitle();
    if (!MainActivity.ready()) { go(typing ? "type" : "talk"); return; } // the page isn't running, or has never had the microphone
    LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setPadding(dp(12), dp(6), dp(12), dp(8)); l.setBackground(shape(ORANGE, Color.BLACK, dp(2), dp(18)));
    // top to bottom: what she last said, whether the microphone is on, your words as they arrive, and what's happening
    before = text("", 13, false); before.setVisibility(View.GONE); beforeBox = new ScrollView(this) { @Override protected void onMeasure(int w, int h) { super.onMeasure(w, MeasureSpec.makeMeasureSpec(dp(110), MeasureSpec.AT_MOST)); } }; beforeBox.addView(before); l.addView(beforeBox);
    light = text("", 14, true); light.setVisibility(View.GONE); l.addView(light);
    heard = text("", 14, true); told = text("One second...", 14, false); told.setMaxLines(5); told.setEllipsize(android.text.TextUtils.TruncateAt.END); l.addView(heard); l.addView(told);
    row = new LinearLayout(this); HorizontalScrollView across = new HorizontalScrollView(this); across.addView(row); l.addView(across);
    line = new LinearLayout(this); entry = field("type to Olive"); entry.setOnTouchListener((v, e) -> { if (e.getActionMasked() == MotionEvent.ACTION_UP) typeNow(); return false; });
    line.addView(entry, new LinearLayout.LayoutParams(0, -2, 1)); line.addView(button("send", true, this::send)); line.setVisibility(typing ? View.VISIBLE : View.GONE); l.addView(line);
    FrameLayout all = backable(l, this::closeBubble); Point s = size();
    bubbleAt = box(s.x - dp(24), -2, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL); bubbleAt.x = dp(12);
    int y = olive == null ? dp(36) : olive.at.y + birdWide("olive") + dp(34); bubbleAt.y = y > s.y - dp(300) && olive != null ? Math.max(0, olive.at.y - dp(200)) : y;
    if (!wins.isEmpty()) { bubbleAt.gravity = Gravity.BOTTOM | Gravity.START; bubbleAt.y = dp(56); } // keep off whatever you're reading
    if (!add(all, bubbleAt)) return; bubble = all; buttons = ""; MainActivity.page("window.olivePanel = true", null);
    if (typing) hand.postDelayed(this::typeNow, 250); else listen(); hand.post(tick);
  }
  private void listen() { keyboard(bubble, bubbleAt, entry, false); if (MainActivity.calling()) { MainActivity.carryOn(); return; } try { startActivity(new Intent(this, Prime.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION)); } catch (RuntimeException e) { say("Android wouldn't start the microphone from here."); } }
  private void typeNow() { if (bubble == null) return; line.setVisibility(View.VISIBLE); if ((bubbleAt.flags & WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE) != 0) { MainActivity.page("typeof phonePanel === 'function' && phoneDo('panel-type')", null); keyboard(bubble, bubbleAt, entry, true); } }
  private void send() { String s = entry.getText().toString(); entry.setText(""); keyboard(bubble, bubbleAt, entry, false); MainActivity.page("typeof phoneSend === 'function' && phoneSend(" + JSONObject.quote(s) + ")", null); }
  private void closeBubble() { if (bubble == null) return; keyboard(bubble, bubbleAt, entry, false); drop(bubble); bubble = null; MainActivity.page("window.olivePanel = false", null); }
  private void fill(JSONObject o) {
    if (bubble == null) return; String you = o.optString("you"), said = o.optString("said"); if (said.isEmpty()) said = o.optString("reply");
    String last = o.optString("reply"); boolean keep = !last.isEmpty() && !said.contains(last);
    if (keep && !last.contentEquals(before.getText())) before.setText(last); before.setVisibility(keep ? View.VISIBLE : View.GONE); beforeBox.setVisibility(before.getVisibility());
    if (!rec.isEmpty()) { long secs = (SystemClock.uptimeMillis() - recSince) / 1000; light.setText(rec.equals("paused") ? "❚❚ Paused, not recording" : "● Recording  " + secs / 60 + ":" + (secs % 60 < 10 ? "0" : "") + secs % 60); light.setTextColor(rec.equals("paused") ? Color.BLACK : 0xFFB3140A); } light.setVisibility(rec.isEmpty() ? View.GONE : View.VISIBLE);
    if (!rec.isEmpty() && you.length() > 150) { int from = you.indexOf(' ', you.length() - 150); you = "…" + you.substring(from < 0 ? you.length() - 150 : from); } // your newest words, not your first ones
    if (!you.contentEquals(heard.getText())) heard.setText(you); if (!said.contentEquals(told.getText())) told.setText(said); heard.setVisibility(you.isEmpty() ? View.GONE : View.VISIBLE);
    List<String> names = new ArrayList<>(); JSONArray a = o.optJSONArray("buttons"); for (int n = 0; a != null && n < a.length(); n++) names.add(a.optString(n));
    if (!names.contains("talk to Olive") && !names.contains("press again to unmute") && !names.contains("keep talking") && !names.contains("I'm done")) names.add("talk");
    if (!names.contains("I'm done")) names.add("type"); if (o.optBoolean("call")) names.add("hang up"); names.add("close");
    if (names.toString().equals(buttons)) return; buttons = names.toString(); row.removeAllViews();
    for (String name : names) {
      Runnable run = name.equals("talk") || name.equals("keep talking") || (name.equals("talk to Olive") && !o.optBoolean("call")) ? this::listen : name.equals("type") ? this::typeNow : name.equals("close") ? this::closeBubble : () -> MainActivity.page("phoneTap(" + JSONObject.quote(name) + ")", null);
      row.addView(button(name, name.equals("I'm done") || name.equals("press again to unmute"), run));
    }
  }

  // ---------- the other birds' little windows: one each, as many open as you like ----------
  private class Win {
    String id, look = "";
    View view;
    WindowManager.LayoutParams at;
    TextView title, text;
    ScrollView scroll;
    LinearLayout buttons, line;
    EditText entry;
  }
  private final Map<String, Win> wins = new LinkedHashMap<>();

  private void closeWindow(String id) { Win w = wins.remove(id); if (w == null) return; keyboard(w.view, w.at, w.entry, false); drop(w.view); }
  private void closeWindows() { for (String id : new ArrayList<>(wins.keySet())) closeWindow(id); }
  private void raise(Win w) { if (wins.get(w.id) != w) return; drop(w.view); if (!add(w.view, w.at)) wins.remove(w.id); }
  private void openWindow(Pet pet) {
    closeHalo(); closeWindow(pet.id); if (subOf == pet) unsubtitle(); Point s = size(); final Win w = new Win(); w.id = pet.id;
    LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setPadding(dp(12), dp(6), dp(12), dp(10)); l.setBackground(shape(ORANGE, Color.BLACK, dp(2), dp(18)));
    LinearLayout top = new LinearLayout(this); top.setGravity(Gravity.CENTER_VERTICAL); w.title = text(pet.name, 17, true); top.addView(w.title, new LinearLayout.LayoutParams(0, -2, 1)); top.addView(button("open app", false, () -> go(""))); top.addView(button("close", false, () -> closeWindow(w.id))); l.addView(top);
    w.text = text("", 13, false); w.scroll = new ScrollView(this); w.scroll.addView(w.text); l.addView(w.scroll, new LinearLayout.LayoutParams(-1, wins.isEmpty() ? Math.min(dp(230), s.y / 3) : Math.min(dp(160), s.y / 5)));
    w.buttons = new LinearLayout(this); w.buttons.setOrientation(LinearLayout.VERTICAL); l.addView(w.buttons);
    w.line = new LinearLayout(this); w.entry = field(pet.id.equals("goose") ? "reply to Claude Code" : "reply");
    w.entry.setOnTouchListener((v, e) -> { if (e.getActionMasked() == MotionEvent.ACTION_UP && (w.at.flags & WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE) != 0) keyboard(w.view, w.at, w.entry, true); return false; });
    w.line.addView(w.entry, new LinearLayout.LayoutParams(0, -2, 1)); w.line.addView(button("send", true, () -> { String t = w.entry.getText().toString(); if (t.trim().isEmpty()) return; w.entry.setText(""); keyboard(w.view, w.at, w.entry, false); MainActivity.page("phoneReply(" + JSONObject.quote(t) + ")", null); say("Sent to Claude Code."); })); l.addView(w.line);
    l.addView(button("dismiss " + first(pet), false, () -> away(pet)), new LinearLayout.LayoutParams(-1, -2));
    ScrollView whole = new ScrollView(this); whole.addView(l); w.view = backable(whole, () -> closeWindow(w.id));
    w.at = box(s.x - dp(20), -2, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL); w.at.x = dp(10); w.at.y = dp(40) + wins.size() * dp(72); // each one lower, so every name shows
    final float[] grab = new float[2]; // drag it by its name; a tap on the name brings it to the front
    w.title.setOnTouchListener((v, e) -> {
      if (e.getActionMasked() == MotionEvent.ACTION_DOWN) { grab[0] = e.getRawY(); grab[1] = w.at.y; }
      else if (e.getActionMasked() == MotionEvent.ACTION_MOVE) { w.at.y = clamp(Math.round(grab[1] + e.getRawY() - grab[0]), s.y - dp(200)); move(w.view, w.at); }
      else if (e.getActionMasked() == MotionEvent.ACTION_UP && Math.abs(e.getRawY() - grab[0]) < dp(8)) hand.post(() -> raise(w));
      return true;
    });
    if (!add(w.view, w.at)) return; wins.put(w.id, w); fillWindow(w); hand.post(tick);
  }
  private void fillWindows() { for (Win w : new ArrayList<>(wins.values())) fillWindow(w); }
  private void fillWindow(Win w) {
    Pet pet = flock.get(w.id); if (pet == null || pet.data == null) { closeWindow(w.id); return; }
    JSONObject d = pet.data; String look = d.optString("key") + d.optString("detail") + d.optString("line"); if (look.equals(w.look)) return;
    boolean fresh = !w.look.startsWith(d.optString("key")); w.look = look;
    w.title.setText(pet.name + ": " + d.optString("line")); w.title.setMaxLines(2); w.text.setText(d.optString("detail")); w.line.setVisibility(d.optBoolean("reply") ? View.VISIBLE : View.GONE);
    if (d.optString("state").equals("working")) w.scroll.post(() -> w.scroll.fullScroll(View.FOCUS_DOWN)); else if (fresh) w.scroll.post(() -> w.scroll.scrollTo(0, 0));
    if (!fresh) return; w.buttons.removeAllViews(); // buttons only change when the question does
    JSONArray a = d.optJSONArray("actions"); for (int n = 0; a != null && n < a.length(); n++) {
      JSONArray x = a.optJSONArray(n); if (x == null) continue; final String label = x.optString(0), key = x.optString(1);
      Button b = button(label, n == 0 && d.optString("state").equals("needs"), key.contains("|app|") ? () -> go("") : () -> MainActivity.page("phoneAct(" + JSONObject.quote(key) + ")", null));
      ((LinearLayout.LayoutParams) b.getLayoutParams()).width = -1; w.buttons.addView(b);
    }
  }

  // ---------- what the page says is going on ----------
  private final Runnable tick = new Runnable() { @Override public void run() {
    hand.removeCallbacks(this);
    MainActivity.page("typeof phoneFlock === 'function' ? {panel: phonePanel(), birds: phoneFlock()} : null", Bird.this::update);
    hand.postDelayed(this, bubble != null || !wins.isEmpty() || !rec.isEmpty() || talking ? 500 : 2500);
  } };
  private void update(String json) {
    JSONObject o; try { o = new JSONObject(json); } catch (JSONException e) { if (bubble != null) told.setText("Restart Olive on your PC, then try again."); return; }
    JSONObject said = o.optJSONObject("panel"); if (said != null) { String ask = said.optString("ask"); if (!ask.equals(asked)) { asked = ask; alert(ask); } String now = said.optString("rec"); if (rec.isEmpty() && !now.isEmpty()) recSince = SystemClock.uptimeMillis(); rec = now; fill(said); }
    if (!allowed() || scattered || busy || panel != null) return;
    light();
    JSONArray birds = o.optJSONArray("birds"); Set<String> here = new HashSet<>();
    for (int n = 0; birds != null && n < birds.length(); n++) {
      JSONObject d = birds.optJSONObject(n); if (d == null) continue; String id = d.optString("id"), key = d.optString("key"), state = d.optString("state");
      if (key.equals(shooed.get(id))) continue; shooed.remove(id); here.add(id);
      Pet p = flock.get(id);
      if (p == null) {
        int picture = getResources().getIdentifier("float_" + d.optString("art"), "drawable", getPackageName()); p = hatch(id, d.optString("name"), picture == 0 ? R.drawable.float_marple : picture, d.optInt("dir", 1)); if (p == null) continue;
        boolean left = flock.size() % 2 == (saved(this).getBoolean("birdLeft", false) ? 1 : 0); Point at = spot(p, left ? 0 : size().x - birdWide(id), homeY() + dp(130)); flock.put(id, p); flyIn(p, at.x, at.y);
      }
      p.data = d; boolean changed = !p.state.equals(state); p.key = key; p.state = state;
      if (state.equals("needs")) { if (changed) { tell(p, "tap me: " + p.name + " needs your OK"); hand.removeCallbacks(p.hush); hand.post(jump); } }
      else if (changed) { tell(p, p.name + ": " + d.optString("line")); if (!state.equals("working")) hop(p, 3); }
      if (askFor.startsWith(id + " ") && !askFor.endsWith(" routes") && !askFor.equals(id + " " + key)) closeHalo(); // the question moved on
    }
    for (Iterator<Map.Entry<String, Pet>> i = flock.entrySet().iterator(); i.hasNext();) { Map.Entry<String, Pet> e = i.next(); if (!here.contains(e.getKey())) { Pet p = e.getValue(); p.state = ""; if (wins.containsKey(e.getKey()) || (e.getKey().equals("mabel") && (note != null || SystemClock.uptimeMillis() < p.invited))) continue; leave(p, true); i.remove(); } } // not while you're reading it, or asking her
    fillWindows(); listenForShakes(olive != null || !flock.isEmpty());
    JSONObject saying = said == null ? null : said.optJSONObject("sub"); talking = saying != null || (said != null && said.optBoolean("call")); subtitle(saying, rec.isEmpty() || said == null ? "" : said.optString("you").replaceFirst("^You: ", "").trim());
  }
  /** With the bubble shut, Olive herself still says that the microphone is on. */
  private boolean lit, talking; // talking: in a call, or something's being said, so look often
  private void light() {
    if (olive == null) return; boolean on = !rec.isEmpty();
    if (on) { hand.removeCallbacks(olive.hush); olive.tag.setText(rec.equals("paused") ? "❚❚ paused" : "● recording"); olive.tag.setTextColor(rec.equals("paused") ? Color.BLACK : 0xFFB3140A); olive.tag.setVisibility(View.VISIBLE); }
    else if (lit) { olive.tag.setVisibility(View.GONE); olive.tag.setTextColor(Color.BLACK); }
    lit = on;
  }
  private void alert(String ask) {
    android.app.NotificationManager m = getSystemService(android.app.NotificationManager.class);
    if (ask.isEmpty()) { m.cancel(2); return; } if (MainActivity.front) return;
    m.createNotificationChannel(new android.app.NotificationChannel("asks", "Claude Code needs you", android.app.NotificationManager.IMPORTANCE_HIGH));
    android.app.PendingIntent open = android.app.PendingIntent.getActivity(this, 2, new Intent(this, MainActivity.class), android.app.PendingIntent.FLAG_IMMUTABLE);
    m.notify(2, new android.app.Notification.Builder(this, "asks").setSmallIcon(R.drawable.bird).setContentTitle("Claude Code is waiting for you").setContentText(ask).setContentIntent(open).setAutoCancel(true).build());
  }

  // ---------- getting to the app ----------
  private void go(String what) {
    closeHalo(); closeBubble(); closeWindows(); closeNote(); unsubtitle(); MainActivity.todo = what;
    try { startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (RuntimeException e) { say("Android wouldn't open Olive from here. Open it from its icon."); look(); }
  }

  // ---------- one picture, only after a tap, and only sent after a second one ----------
  private void shoot() {
    if (busy || Build.VERSION.SDK_INT < 30 || !allowed()) return; busy = true; clear(); // no birds in the picture
    hand.postDelayed(() -> { if (!allowed()) { finish(""); return; } takeScreenshot(Display.DEFAULT_DISPLAY, getMainExecutor(), new TakeScreenshotCallback() {
      @Override public void onSuccess(ScreenshotResult r) {
        Bitmap b = null; try (HardwareBuffer h = r.getHardwareBuffer()) { Bitmap raw = Bitmap.wrapHardwareBuffer(h, r.getColorSpace()); if (raw != null) b = raw.copy(Bitmap.Config.ARGB_8888, false); } catch (RuntimeException | OutOfMemoryError e) { }
        if (b == null) finish("The picture didn't come out. Try again."); else { busy = false; confirm(b); }
      }
      @Override public void onFailure(int why) { finish(why == 6 ? "This app doesn't allow pictures of its screen." : "Android didn't take the picture. Wait a second and try again."); }
    }); }, 350);
  }
  private void finish(String why) { busy = false; if (!why.isEmpty()) say(why); look(); }
  private void closePanel() { drop(panel); panel = null; }
  private void back() { closePanel(); look(); }
  private void confirm(Bitmap b) {
    if (!allowed()) { b.recycle(); look(); return; }
    clear(); LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setPadding(dp(18), dp(14), dp(18), dp(18)); l.setBackground(shape(ORANGE, Color.BLACK, dp(2), dp(18))); l.setClickable(true);
    l.addView(text("Send this screenshot to Olive?", 19, true));
    ImageView i = new ImageView(this); i.setImageBitmap(b); i.setAdjustViewBounds(true); i.setContentDescription("The picture that will be sent"); i.setBackgroundColor(Color.BLACK); i.setPadding(dp(2), dp(2), dp(2), dp(2));
    l.addView(i, new LinearLayout.LayoutParams(-1, Math.min(dp(300), size().y / 3)));
    l.addView(text("It goes to your PC and waits by the message box. Claude only gets it when you send your message.", 14, false));
    l.addView(button("no, delete it", false, this::back)); l.addView(button("yes, send it", true, () -> { ByteArrayOutputStream o = new ByteArrayOutputStream(); b.compress(Bitmap.CompressFormat.JPEG, 88, o); MainActivity.shot = o.toByteArray(); closePanel(); go(""); }));
    FrameLayout all = backable(new View(this), this::back); all.removeAllViews(); all.setBackgroundColor(0x99000000); all.setOnClickListener(v -> back()); ScrollView s = new ScrollView(this); s.addView(l);
    all.addView(s, new FrameLayout.LayoutParams(Math.min(size().x - dp(32), dp(380)), -2, Gravity.CENTER)); all.setPadding(0, dp(40), 0, dp(40));
    if (add(all, box(-1, -1, WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN))) panel = all; else look();
  }
}
