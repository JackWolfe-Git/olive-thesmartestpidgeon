package app.olive;

import android.accessibilityservice.AccessibilityService;
import android.app.KeyguardManager;
import android.content.*;
import android.content.res.Configuration;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.hardware.HardwareBuffer;
import android.os.*;
import android.view.*;
import android.view.accessibility.AccessibilityEvent;
import android.widget.*;
import java.io.ByteArrayOutputStream;

/**
 * The pigeon who stays on screen when you leave the app. It takes a picture only when you tap for one, and shows you it before it goes anywhere.
 * Android lets it draw over other apps and take that picture; it doesn't ask to read what's on the screen, and it gets no events from other apps.
 * Dismissed, it isn't on screen and can't take pictures until you bring it back from inside Olive.
 */
public class Bird extends AccessibilityService {
  static Bird now;
  private final Handler hand = new Handler(Looper.getMainLooper());
  private WindowManager wm;
  private View bird, panel, bin;
  private WindowManager.LayoutParams at;
  private boolean busy;
  private final BroadcastReceiver lock = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) { if (Intent.ACTION_SCREEN_OFF.equals(i.getAction())) { closePanel(); hide(); } else look(); } };

  // ---------- whether it's allowed to be out ----------
  static SharedPreferences saved(Context c) { return c.getSharedPreferences("olive", MODE_PRIVATE); }
  static boolean wanted(Context c) { return saved(c).getBoolean("bird", true); }
  static void want(Context c, boolean yes) { saved(c).edit().putBoolean("bird", yes).apply(); if (now != null) now.look(); }
  static void check() { if (now != null) now.look(); }
  private boolean locked() { return getSystemService(KeyguardManager.class).isKeyguardLocked(); }
  private boolean allowed() { return wanted(this) && !locked() && !MainActivity.front && !saved(this).getString("address", "").isEmpty(); }
  private void look() { if (allowed()) { if (!busy && panel == null && talk == null) show(); } else { closePanel(); closeTalk(); hide(); } }

  @Override protected void onServiceConnected() {
    now = this; wm = getSystemService(WindowManager.class); IntentFilter f = new IntentFilter(Intent.ACTION_SCREEN_OFF); f.addAction(Intent.ACTION_USER_PRESENT);
    if (Build.VERSION.SDK_INT >= 33) registerReceiver(lock, f, RECEIVER_NOT_EXPORTED); else registerReceiver(lock, f); look(); hand.post(tick);
  }
  @Override public void onAccessibilityEvent(AccessibilityEvent e) { }
  @Override public void onInterrupt() { }
  @Override public boolean onUnbind(Intent i) { gone(); return super.onUnbind(i); }
  @Override public void onDestroy() { gone(); super.onDestroy(); }
  private void gone() { if (now != this) return; now = null; hand.removeCallbacksAndMessages(null); closePanel(); closeTalk(); hide(); try { unregisterReceiver(lock); } catch (IllegalArgumentException e) { } }
  @Override public void onConfigurationChanged(Configuration c) { super.onConfigurationChanged(c); if (bird != null) { hide(); look(); } }

  // ---------- drawing ----------
  private int dp(float n) { return Math.round(n * getResources().getDisplayMetrics().density); }
  private Point size() { Point p = new Point(); wm.getDefaultDisplay().getRealSize(p); return p; }
  private WindowManager.LayoutParams box(int w, int h, int flags) { WindowManager.LayoutParams p = new WindowManager.LayoutParams(w, h, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, flags, PixelFormat.TRANSLUCENT); p.gravity = Gravity.TOP | Gravity.START; return p; }
  private static GradientDrawable shape(int fill, int edge, int width, boolean round) { GradientDrawable g = new GradientDrawable(); if (round) g.setShape(GradientDrawable.OVAL); g.setColor(fill); g.setStroke(width, edge); return g; }
  private void drop(View v) { if (v != null) try { wm.removeViewImmediate(v); } catch (IllegalArgumentException e) { } }
  private void hide() { drop(bird); bird = null; drop(bin); bin = null; }
  private int clamp(int n, int most) { return Math.max(0, Math.min(n, most)); }

  private void show() {
    if (bird != null) return; Point s = size(); int d = dp(92);
    FrameLayout f = new FrameLayout(this); f.setContentDescription("Olive. Tap for the menu, or drag to the bottom to dismiss.");
    ImageView i = new ImageView(this); i.setImageResource(R.drawable.icon_front); f.addView(i, new FrameLayout.LayoutParams(dp(164), dp(164), Gravity.CENTER)); // just the pigeon: the picture is see-through with space round it, so it's drawn bigger than its touch area
    at = box(d, d, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN);
    at.x = saved(this).getBoolean("birdLeft", false) ? 0 : s.x - d; at.y = clamp(Math.round(saved(this).getFloat("birdHeight", .35f) * s.y), s.y - d * 2);
    f.setOnClickListener(v -> menu()); f.setOnTouchListener(new Drag()); try { wm.addView(f, at); bird = f; } catch (RuntimeException e) { bird = null; }
  }

  /** A short touch is a tap. Moving it drags the bird, and the bottom middle of the screen dismisses it. */
  private class Drag implements View.OnTouchListener {
    private float x, y; private int fromX, fromY; private boolean moving;
    private boolean overBin(MotionEvent e) { Point s = size(); return e.getRawY() > s.y - dp(170) && Math.abs(e.getRawX() - s.x / 2f) < dp(90); }
    @Override public boolean onTouch(View v, MotionEvent e) {
      Point s = size(); int d = v.getWidth();
      switch (e.getActionMasked()) {
        case MotionEvent.ACTION_DOWN: x = e.getRawX(); y = e.getRawY(); fromX = at.x; fromY = at.y; moving = false; return true;
        case MotionEvent.ACTION_MOVE:
          if (!moving && Math.hypot(e.getRawX() - x, e.getRawY() - y) < ViewConfiguration.get(Bird.this).getScaledTouchSlop() * 1.5) return true;
          if (!moving) { moving = true; showBin(); }
          at.x = clamp(fromX + Math.round(e.getRawX() - x), s.x - d); at.y = clamp(fromY + Math.round(e.getRawY() - y), s.y - d); if (bird == v) wm.updateViewLayout(v, at);
          if (bin != null) { bin.setScaleX(overBin(e) ? 1f : .8f); bin.setScaleY(overBin(e) ? 1f : .8f); } return true;
        case MotionEvent.ACTION_UP:
          if (!moving) { v.performClick(); return true; }
          if (overBin(e)) { dismiss(); return true; }
          settle(v, s, d); return true;
        case MotionEvent.ACTION_CANCEL: if (moving) settle(v, s, d); return true;
      }
      return false;
    }
    private void settle(View v, Point s, int d) {
      drop(bin); bin = null; boolean left = at.x + d / 2 < s.x / 2; at.x = left ? 0 : s.x - d; if (bird == v) wm.updateViewLayout(v, at);
      saved(Bird.this).edit().putBoolean("birdLeft", left).putFloat("birdHeight", at.y / (float) s.y).apply();
    }
  }
  private void showBin() {
    Point s = size(); int d = dp(96); TextView t = text("dismiss", 14, true); t.setGravity(Gravity.CENTER); t.setTextColor(0xFFFFA500); t.setPadding(0, 0, 0, 0); t.setBackground(shape(Color.BLACK, 0xFFFFA500, dp(2), true)); t.setScaleX(.8f); t.setScaleY(.8f);
    WindowManager.LayoutParams p = box(d, d, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN); p.x = (s.x - d) / 2; p.y = s.y - d - dp(60);
    try { wm.addView(t, p); bin = t; } catch (RuntimeException e) { bin = null; }
  }
  private void dismiss() { want(this, false); closePanel(); hide(); say("Dismissed. To bring the pigeon back, hold Olive's icon and tap Floating pigeon."); }
  private void say(String s) { Toast.makeText(this, s, Toast.LENGTH_LONG).show(); }

  // ---------- the menu ----------
  private TextView text(String s, float size, boolean bold) { TextView t = new TextView(this); t.setText(s); t.setTextSize(size); t.setTextColor(Color.BLACK); t.setTypeface(Typeface.MONOSPACE, bold ? Typeface.BOLD : Typeface.NORMAL); t.setPadding(0, dp(4), 0, dp(8)); return t; }
  private Button button(String s, boolean main, Runnable run) {
    Button b = new Button(this); b.setText(s); b.setAllCaps(false); b.setTextSize(17); b.setTypeface(Typeface.MONOSPACE, Typeface.BOLD); b.setTextColor(main ? 0xFFFFA500 : Color.BLACK); b.setBackground(shape(main ? Color.BLACK : Color.WHITE, Color.BLACK, dp(2), false)); b.setStateListAnimator(null);
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, dp(56)); p.topMargin = dp(10); b.setLayoutParams(p); final long born = SystemClock.uptimeMillis();
    b.setOnClickListener(v -> { if (SystemClock.uptimeMillis() - born > 600) run.run(); }); return b; // not the tail of another tap
  }
  private LinearLayout open(Runnable away) {
    closePanel(); hide(); LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setPadding(dp(18), dp(14), dp(18), dp(18)); l.setBackground(shape(0xFFFFA500, Color.BLACK, dp(2), false)); l.setClickable(true);
    FrameLayout all = new FrameLayout(this) { @Override public boolean dispatchKeyEvent(KeyEvent e) { if (e.getKeyCode() == KeyEvent.KEYCODE_BACK) { if (e.getAction() == KeyEvent.ACTION_UP) away.run(); return true; } return super.dispatchKeyEvent(e); } };
    all.setBackgroundColor(0x99000000); all.setOnClickListener(v -> away.run()); ScrollView s = new ScrollView(this); s.addView(l);
    int w = Math.min(size().x - dp(32), dp(380)); all.addView(s, new FrameLayout.LayoutParams(w, -2, Gravity.CENTER)); all.setPadding(0, dp(40), 0, dp(40));
    try { wm.addView(all, box(-1, -1, WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN)); panel = all; } catch (RuntimeException e) { panel = null; } return l;
  }
  private void closePanel() { drop(panel); panel = null; }
  private void back() { closePanel(); look(); }
  private void menu() {
    LinearLayout l = open(this::back); l.addView(text("Olive", 22, true));
    if (Build.VERSION.SDK_INT >= 30) l.addView(button("take a screenshot", true, this::shoot));
    l.addView(button("talk", false, () -> openTalk(false))); l.addView(button("type", false, () -> openTalk(true))); l.addView(button("open the app", false, () -> go(""))); l.addView(button("dismiss the pigeon", false, this::dismiss)); l.addView(button("close this menu", false, this::back));
  }
  private void go(String what) {
    closePanel(); hide(); MainActivity.todo = what;
    try { startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (RuntimeException e) { say("Android wouldn't open Olive from here. Open it from its icon."); look(); }
  }

  // ---------- the small panel for talking and typing over another app ----------
  private View talk;
  private WindowManager.LayoutParams talkAt;
  private TextView heard, told, needs;
  private LinearLayout row;
  private ScrollView words;
  private EditText box;
  private String buttons = "", asked = "";
  private final Runnable tick = new Runnable() { @Override public void run() {
    hand.removeCallbacks(this); MainActivity.page("typeof phonePanel === 'function' ? phonePanel() : null", Bird.this::update); hand.postDelayed(this, talk != null ? 600 : 4000);
  } };

  private void openTalk(boolean typing) {
    closePanel(); hide();
    if (!MainActivity.ready()) { go(typing ? "type" : "talk"); return; } // the page isn't running, or has never had the microphone
    LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setPadding(dp(12), dp(8), dp(12), dp(10)); l.setBackground(shape(0xFFFFA500, Color.BLACK, dp(2), false));
    LinearLayout top = new LinearLayout(this); top.setGravity(Gravity.CENTER_VERTICAL); top.addView(text("Olive", 19, true), new LinearLayout.LayoutParams(0, -2, 1)); top.addView(small("open app", false, () -> go(""))); top.addView(small("close", false, () -> { closeTalk(); look(); })); l.addView(top);
    needs = text("", 15, true); needs.setBackgroundColor(Color.WHITE); needs.setPadding(dp(8), dp(8), dp(8), dp(8)); needs.setVisibility(View.GONE); needs.setOnClickListener(v -> go("")); l.addView(needs);
    heard = text("", 15, true); told = text("One second...", 15, false); LinearLayout both = new LinearLayout(this); both.setOrientation(LinearLayout.VERTICAL); both.addView(heard); both.addView(told);
    words = new ScrollView(this); words.addView(both); l.addView(words, new LinearLayout.LayoutParams(-1, dp(120)));
    row = new LinearLayout(this); HorizontalScrollView across = new HorizontalScrollView(this); across.addView(row); l.addView(across);
    LinearLayout line = new LinearLayout(this); box = new EditText(this); box.setHint("type to Olive"); box.setTextSize(16); box.setMaxLines(3); box.setTextColor(Color.BLACK); box.setHintTextColor(0xFF666666); box.setBackgroundColor(Color.WHITE); box.setPadding(dp(10), dp(10), dp(10), dp(10));
    box.setOnTouchListener((v, e) -> { if (e.getActionMasked() == MotionEvent.ACTION_UP) typeNow(); return false; });
    line.addView(box, new LinearLayout.LayoutParams(0, -2, 1)); line.addView(small("send", true, this::send)); l.addView(line);
    FrameLayout all = new FrameLayout(this) { @Override public boolean dispatchKeyEvent(KeyEvent e) { if (e.getKeyCode() == KeyEvent.KEYCODE_BACK) { if (e.getAction() == KeyEvent.ACTION_UP) { closeTalk(); look(); } return true; } return super.dispatchKeyEvent(e); } };
    all.addView(l);
    talkAt = box(size().x - dp(16), -2, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL); talkAt.x = dp(8); talkAt.y = dp(36); // at the top, clear of the keyboard, and the app underneath still works
    try { wm.addView(all, talkAt); talk = all; } catch (RuntimeException e) { talk = null; look(); return; }
    buttons = ""; MainActivity.page("window.olivePanel = true", null);
    if (typing) hand.postDelayed(this::typeNow, 250); else listen();
    hand.post(tick);
  }
  private void listen() { keyboard(false); try { startActivity(new Intent(this, Prime.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION)); } catch (RuntimeException e) { say("Android wouldn't start the microphone from here."); } }
  private void typeNow() { if (talk == null) return; if ((talkAt.flags & WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE) != 0) { MainActivity.page("typeof phonePanel === 'function' && phoneDo('panel-type')", null); keyboard(true); } }
  private void keyboard(boolean on) {
    if (talk == null) return; android.view.inputmethod.InputMethodManager k = getSystemService(android.view.inputmethod.InputMethodManager.class);
    if (on) talkAt.flags &= ~WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE; else { k.hideSoftInputFromWindow(box.getWindowToken(), 0); talkAt.flags |= WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE; }
    wm.updateViewLayout(talk, talkAt); if (on) hand.postDelayed(() -> { if (talk != null) { box.requestFocus(); k.showSoftInput(box, 0); } }, 200);
  }
  private void send() { String s = box.getText().toString(); box.setText(""); keyboard(false); MainActivity.page("typeof phoneSend === 'function' && phoneSend(" + org.json.JSONObject.quote(s) + ")", null); }
  private Button small(String s, boolean main, Runnable run) {
    Button b = button(s, main, run); b.setTextSize(15); b.setMinWidth(0); b.setMinimumWidth(0); b.setPadding(dp(14), 0, dp(14), 0);
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-2, dp(46)); p.leftMargin = dp(6); p.topMargin = dp(6); b.setLayoutParams(p); return b;
  }
  private void closeTalk() { if (talk == null) return; keyboard(false); drop(talk); talk = null; MainActivity.page("window.olivePanel = false", null); }

  /** What the page is showing now. Also how you hear that Claude Code is waiting, instead of it sitting there unnoticed. */
  private void update(String json) {
    org.json.JSONObject o; try { o = new org.json.JSONObject(json); } catch (org.json.JSONException e) { if (talk != null) told.setText("Restart Olive on your PC, then try again."); return; }
    String ask = o.optString("ask"); if (!ask.equals(asked)) { asked = ask; alert(ask); }
    if (talk == null) return;
    needs.setText(ask + " Tap here to answer."); needs.setVisibility(ask.isEmpty() ? View.GONE : View.VISIBLE);
    String you = o.optString("you"), said = o.optString("said"); if (said.isEmpty()) said = o.optString("reply");
    if (!you.contentEquals(heard.getText()) || !said.contentEquals(told.getText())) { heard.setText(you); told.setText(said); words.post(() -> words.fullScroll(View.FOCUS_DOWN)); }
    java.util.List<String> names = new java.util.ArrayList<>(); org.json.JSONArray a = o.optJSONArray("buttons"); for (int n = 0; a != null && n < a.length(); n++) names.add(a.optString(n));
    if (!names.contains("talk to Olive") && !names.contains("keep talking") && !names.contains("I'm done")) names.add("talk");
    if (o.optBoolean("call")) names.add("hang up");
    if (names.toString().equals(buttons)) return; buttons = names.toString(); row.removeAllViews();
    for (String name : names) {
      boolean mic = name.equals("talk") || name.equals("talk to Olive") || name.equals("keep talking");
      row.addView(small(name, name.equals("I'm done"), mic ? this::listen : () -> MainActivity.page("phoneTap(" + org.json.JSONObject.quote(name) + ")", null)));
    }
  }
  private void alert(String ask) {
    android.app.NotificationManager m = getSystemService(android.app.NotificationManager.class);
    if (ask.isEmpty()) { m.cancel(2); return; } if (MainActivity.front) return;
    m.createNotificationChannel(new android.app.NotificationChannel("asks", "Claude Code needs you", android.app.NotificationManager.IMPORTANCE_HIGH));
    android.app.PendingIntent open = android.app.PendingIntent.getActivity(this, 2, new Intent(this, MainActivity.class), android.app.PendingIntent.FLAG_IMMUTABLE);
    m.notify(2, new android.app.Notification.Builder(this, "asks").setSmallIcon(R.drawable.bird).setContentTitle("Claude Code is waiting for you").setContentText(ask).setContentIntent(open).setAutoCancel(true).build());
    say("Claude Code is waiting for you.");
  }

  // ---------- one picture, only after a tap, and only sent after a second one ----------
  private void shoot() {
    if (busy || Build.VERSION.SDK_INT < 30 || !allowed()) return; busy = true; closePanel(); hide();
    hand.postDelayed(() -> { if (!allowed()) { finish(""); return; } takeScreenshot(Display.DEFAULT_DISPLAY, getMainExecutor(), new TakeScreenshotCallback() { // waits for the menu to leave the screen
      @Override public void onSuccess(ScreenshotResult r) {
        Bitmap b = null; try (HardwareBuffer h = r.getHardwareBuffer()) { Bitmap raw = Bitmap.wrapHardwareBuffer(h, r.getColorSpace()); if (raw != null) b = raw.copy(Bitmap.Config.ARGB_8888, false); } catch (RuntimeException | OutOfMemoryError e) { }
        if (b == null) finish("The picture didn't come out. Try again."); else { busy = false; confirm(b); }
      }
      @Override public void onFailure(int why) { finish(why == 6 ? "This app doesn't allow pictures of its screen." : "Android didn't take the picture. Wait a second and try again."); }
    }); }, 350);
  }
  private void finish(String why) { busy = false; if (!why.isEmpty()) say(why); look(); }
  private void confirm(Bitmap b) {
    if (!allowed()) { b.recycle(); look(); return; }
    LinearLayout l = open(this::back); l.addView(text("Send this screenshot to Olive?", 19, true));
    ImageView i = new ImageView(this); i.setImageBitmap(b); i.setAdjustViewBounds(true); i.setContentDescription("The picture that will be sent"); i.setBackgroundColor(Color.BLACK); i.setPadding(dp(2), dp(2), dp(2), dp(2));
    l.addView(i, new LinearLayout.LayoutParams(-1, Math.min(dp(300), size().y / 3)));
    l.addView(text("It goes to your PC and waits by the message box. Claude only gets it when you send your message.", 14, false));
    l.addView(button("no, delete it", false, this::back)); l.addView(button("yes, send it", true, () -> { ByteArrayOutputStream o = new ByteArrayOutputStream(); b.compress(Bitmap.CompressFormat.JPEG, 88, o); MainActivity.shot = o.toByteArray(); go(""); }));
  }
}
