package app.olive;

import android.Manifest;
import android.app.Activity;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.net.Uri;
import android.os.*;
import android.text.InputType;
import android.view.*;
import android.view.inputmethod.EditorInfo;
import android.webkit.*;
import android.widget.*;
import java.util.ArrayList;

/**
 * A window onto your own Olive, which runs on your own computer. This app holds one thing: the address of that computer.
 * It never asks for, sees or stores a Claude sign-in.
 */
public class MainActivity extends Activity {
  private static final int MIC = 1, FILES = 2;
  private static MainActivity now;
  static boolean front; // whether Olive is the app on screen, so the floating pigeon knows to stay away
  static byte[] shot; static String todo = ""; // what the floating pigeon was asked for, handed over inside the app only
  private SharedPreferences saved;
  private CallView web;
  private boolean inCall, failed, loaded, onStart = true, birdPage;
  private PermissionRequest waiting;
  private ValueCallback<Uri[]> picking;

  /** Keeps the page running during a call, even when another app is in front. */
  class CallView extends WebView {
    CallView(Context c) { super(c); }
    @Override protected void onWindowVisibilityChanged(int v) { super.onWindowVisibilityChanged(inCall ? View.VISIBLE : v); }
  }

  /** The page says when a call starts and ends, and can open the floating pigeon's settings. That's all it can do. */
  class Line {
    @JavascriptInterface public void call(boolean on) { runOnUiThread(() -> setCall(on)); }
    @JavascriptInterface public void bird() { runOnUiThread(() -> birdSettings()); }
    /** Calls dismissed and shooed birds back. No screen comes up unless Android hasn't let the pigeon out at all. */
    @JavascriptInterface public void birds() { runOnUiThread(() -> { if (Bird.now == null) { birdSettings(); return; } Bird.want(MainActivity.this, true); Toast.makeText(MainActivity.this, "They'll be there when you leave Olive.", Toast.LENGTH_SHORT).show(); }); }
  }

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b); now = this; saved = getSharedPreferences("olive", MODE_PRIVATE);
    String at = address();
    if (at.isEmpty() || setupAsked(getIntent())) start(""); else open(at); if (birdAsked(getIntent())) birdsBack();
  }
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); if (setupAsked(i)) start(""); else if (birdAsked(i)) birdsBack(); }
  /** Holding Olive's icon: the birds come back and you're returned to where you were. Settings only show if there's something to set up. */
  private void birdsBack() {
    if (Bird.now == null || address().isEmpty()) { birdSettings(); return; }
    Bird.want(this, true); Toast.makeText(this, "Birds are back.", Toast.LENGTH_SHORT).show(); getWindow().getDecorView().post(() -> moveTaskToBack(true));
  }
  private boolean birdAsked(Intent i) { return i != null && "app.olive.BIRD".equals(i.getAction()); }
  private boolean setupAsked(Intent i) { return i != null && "app.olive.SETUP".equals(i.getAction()); }
  private String address() { return saved.getString("address", ""); }

  // ---------- the first screen ----------
  private int dp(float n) { return Math.round(n * getResources().getDisplayMetrics().density); }
  private TextView words(String s, float size, boolean bold) { TextView t = new TextView(this); t.setText(s); t.setTextSize(size); t.setTextColor(Color.BLACK); t.setTypeface(Typeface.MONOSPACE, bold ? Typeface.BOLD : Typeface.NORMAL); t.setPadding(0, dp(8), 0, dp(8)); return t; }
  private Button button(String s, boolean big, Runnable run) {
    Button b = new Button(this); b.setText(s); b.setAllCaps(false); b.setTypeface(Typeface.MONOSPACE, Typeface.BOLD); b.setTextSize(big ? 20 : 17); b.setTextColor(big ? 0xFFFFA500 : Color.BLACK);
    android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable(); g.setColor(big ? Color.BLACK : Color.WHITE); g.setStroke(dp(2), Color.BLACK); b.setBackground(g); b.setStateListAnimator(null);
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, dp(big ? 84 : 56)); p.topMargin = dp(10); b.setLayoutParams(p); b.setOnClickListener(v -> run.run()); return b;
  }
  private void start(String problem) {
    onStart = true; birdPage = false; leavePage(); LinearLayout box = new LinearLayout(this); box.setOrientation(LinearLayout.VERTICAL); box.setPadding(dp(20), dp(20), dp(20), dp(20)); box.setFocusableInTouchMode(true);
    ImageView bird = new ImageView(this); bird.setImageResource(R.mipmap.icon); bird.setLayoutParams(new LinearLayout.LayoutParams(-1, dp(130))); bird.setContentDescription("Olive the pigeon"); box.addView(bird);
    box.addView(words("Olive", 30, true));
    box.addView(words("A pigeon who lives on your own computer and talks to you.", 16, false));
    if (!problem.isEmpty()) { TextView t = words(problem, 16, true); t.setBackgroundColor(Color.WHITE); t.setPadding(dp(12), dp(12), dp(12), dp(12)); t.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE); box.addView(t); }
    box.addView(button("How to set Olive up", true, this::guide));
    box.addView(words("Already set up? Type the address your computer gave you:", 16, false));
    EditText in = new EditText(this); in.setHint("my-pc.my-tailnet.ts.net:8443"); in.setText(address()); in.setSingleLine(); in.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI); in.setImeOptions(EditorInfo.IME_ACTION_GO); in.setTypeface(Typeface.MONOSPACE); in.setTextColor(Color.BLACK); in.setHintTextColor(0xFF666666); in.setBackgroundColor(Color.WHITE); in.setPadding(dp(12), dp(14), dp(12), dp(14)); in.setContentDescription("Olive's address"); box.addView(in);
    Runnable go = () -> { String at = tidy(in.getText().toString()); if (at == null) start("That doesn't look like an address. It should end in .ts.net, maybe with a number after it."); else open(at); };
    in.setOnEditorActionListener((v, a, e) -> { if (a == EditorInfo.IME_ACTION_GO) go.run(); return a == EditorInfo.IME_ACTION_GO; });
    box.addView(button("open Olive", false, go)); box.addView(button("floating pigeon", false, this::birdSettings));
    ScrollView s = new ScrollView(this); s.setBackgroundColor(0xFFFFA500); s.setFillViewport(true); s.addView(box); setContentView(s);
  }
  /** Only a secure address will do, because phones won't let a page use the microphone without one. */
  static String tidy(String s) {
    s = s.trim().replaceAll("\\s+", ""); if (s.startsWith("http://")) s = s.substring(7); if (!s.startsWith("https://")) s = "https://" + s;
    Uri u = Uri.parse(s); String h = u.getHost(); return h == null || !h.contains(".") || u.getUserInfo() != null ? null : "https://" + h.toLowerCase(java.util.Locale.ROOT) + (u.getPort() > 0 ? ":" + u.getPort() : "") + "/";
  }
  private void guide() {
    onStart = false; birdPage = false; WebView g = new WebView(this); g.setBackgroundColor(0xFFFFA500);
    g.setWebViewClient(new WebViewClient() { @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { if (r.getUrl().toString().equals("olive://back")) start(""); else outside(r.getUrl()); return true; } });
    setContentView(g); g.loadUrl("file:///android_asset/guide.html");
  }

  // ---------- the floating pigeon's settings ----------
  private void birdSettings() {
    birdPage = true; boolean can = Bird.now != null, out = Bird.wanted(this); LinearLayout box = new LinearLayout(this); box.setOrientation(LinearLayout.VERTICAL); box.setPadding(dp(20), dp(20), dp(20), dp(20));
    box.addView(words("Floating pigeon", 26, true));
    box.addView(words(!can ? "Off. It has no access to your screen." : out ? "On. The pigeon appears when you leave Olive." : "Dismissed. It isn't on your screen and can't take pictures.", 17, true));
    box.addView(words("When you're in another app, tap Olive for small buttons to talk, type, take a screenshot or open the app. Other birds fly in while they're busy, and you can tap them to see and answer. One that jumps about needs your OK: tap it for yes, no, or ? to read it all. Olive\'s Mabel button calls Mabel over to tweak the app, fix your website or look something up. Whoever is talking to you has subtitles over their head. Drag a bird to the bottom to send it away, or shake the phone to clear them all. It takes a picture only when you tap for one, and shows you it before sending it to your PC. It also tells you when Claude Code is waiting for your OK.", 15, false));
    if (can) { box.addView(button(out ? "turn all birds off" : "bring the birds back", true, () -> { Bird.want(this, !out); birdSettings(); })); box.addView(button("take its access away", false, () -> { Bird b = Bird.now; if (b != null) b.disableSelf(); getWindow().getDecorView().postDelayed(() -> { if (birdPage) birdSettings(); }, 500); })); }
    else {
      box.addView(words("Android calls this an accessibility service. Its warning is broad, because some of those can read and control the screen. Olive only asks to draw the pigeon and take pictures, not to read or tap things.\n\n1. Tap the black button.\n2. Find Olive, sometimes under Installed apps or Downloaded apps, and turn it on.", 15, false)); box.addView(button("turn it on in Android", true, () -> { Bird.want(this, true); settings(new Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS)); }));
      box.addView(words("If Android says it's a restricted setting: tap below, then the three dots at the top, then Allow restricted settings. Then try step 1 again.", 15, false)); box.addView(button("open Olive's app info", false, () -> settings(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())))));
      box.addView(words("Some banking apps complain while any accessibility service is on. If yours does, take the access away here.", 15, false));
    }
    box.addView(button("back to Olive", false, this::fromBird)); ScrollView s = new ScrollView(this); s.setBackgroundColor(0xFFFFA500); s.setFillViewport(true); s.addView(box);
    // laid over Olive's page, never in place of it: taking the page off the screen can cut off what you're saying
    if (web != null && web.getParent() != null) { closeSheet(); s.setClickable(true); sheet = s; addContentView(s, new ViewGroup.LayoutParams(-1, -1)); } else setContentView(s);
  }
  private View sheet;
  private boolean closeSheet() { View v = sheet; sheet = null; if (v == null || v.getParent() == null) return false; ((ViewGroup) v.getParent()).removeView(v); return true; }
  private void settings(Intent i) { try { startActivity(i); } catch (ActivityNotFoundException e) { Toast.makeText(this, "Open your phone's settings and search for accessibility.", Toast.LENGTH_LONG).show(); } }
  private void fromBird() { birdPage = false; if (closeSheet()) return; if (web != null) setContentView(web); else if (address().isEmpty()) start(""); else open(address()); }
  /** Passes on what the floating pigeon was asked for, once Olive's page is there to take it. */
  private void handOver() {
    if (web == null || !loaded || !front || (shot == null && todo.isEmpty())) return; if (birdPage) fromBird(); final byte[] s = shot; final String t = todo; shot = null; todo = "";
    String js = s != null ? "typeof phoneShot === 'function' && (phoneShot('" + android.util.Base64.encodeToString(s, android.util.Base64.NO_WRAP) + "'), true)" : "typeof phoneDo === 'function' && (phoneDo('" + t + "'), true)";
    web.evaluateJavascript(js, ok -> { if (!"true".equals(ok)) Toast.makeText(this, "Olive's page couldn't take that. Try again once it has loaded.", Toast.LENGTH_LONG).show(); });
    if (t.equals("type")) { web.requestFocus(); final WebView w = web; w.postDelayed(() -> getSystemService(android.view.inputmethod.InputMethodManager.class).showSoftInput(w, 0), 400); }
  }

  // ---------- Olive's page ----------
  private void leavePage() { setCall(false); if (web != null) { WebView old = web; web = null; old.stopLoading(); if (old.getParent() != null) ((ViewGroup) old.getParent()).removeView(old); old.destroy(); } }
  private void open(String at) {
    leavePage(); onStart = false; birdPage = false; failed = false; loaded = false; web = new CallView(this); web.setBackgroundColor(0xFFFFA500);
    WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setTextZoom(100);
    web.addJavascriptInterface(new Line(), "OliveApp"); final String home = Uri.parse(at).getAuthority();
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { if (!r.isForMainFrame() || home.equals(r.getUrl().getAuthority())) return false; outside(r.getUrl()); return true; }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame() && v == web) { failed = true; v.post(() -> start("I can't reach your computer. Check it's awake, and that Tailscale is on here and there. Then tap open Olive.")); } }
      @Override public void onPageFinished(WebView v, String u) { if (!failed && v == web) { saved.edit().putString("address", at).apply(); loaded = true; handOver(); } }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { web = null; v.destroy(); open(at); return true; }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public void onPermissionRequest(PermissionRequest r) { // the microphone, and only for your own Olive
        boolean mine = home.equals(r.getOrigin().getAuthority()), mic = false; for (String x : r.getResources()) mic |= PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x);
        if (!mine || !mic) { r.deny(); return; } if (hasMic()) { grant(r); return; }
        waiting = r; ArrayList<String> ask = new ArrayList<>(); ask.add(Manifest.permission.RECORD_AUDIO); if (Build.VERSION.SDK_INT >= 33) ask.add(Manifest.permission.POST_NOTIFICATIONS); requestPermissions(ask.toArray(new String[0]), MIC);
      }
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
        if (picking != null) picking.onReceiveValue(null); picking = done;
        Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        try { startActivityForResult(i, FILES); } catch (ActivityNotFoundException e) { picking = null; return false; } return true;
      }
    });
    setContentView(web); web.loadUrl(at);
  }
  private void outside(Uri u) { if ("https".equals(u.getScheme()) || "http".equals(u.getScheme())) try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { Toast.makeText(this, "There's no browser to open that.", Toast.LENGTH_LONG).show(); } }
  @Override protected void onActivityResult(int what, int ok, Intent d) {
    super.onActivityResult(what, ok, d); if (what != FILES || picking == null) return; Uri[] out = null;
    if (ok == RESULT_OK && d != null) { ClipData c = d.getClipData(); if (c != null) { out = new Uri[c.getItemCount()]; for (int n = 0; n < out.length; n++) out[n] = c.getItemAt(n).getUri(); } else if (d.getData() != null) out = new Uri[]{d.getData()}; }
    picking.onReceiveValue(out); picking = null;
  }

  // ---------- calls ----------
  private boolean hasMic() { return checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED; }
  private void grant(PermissionRequest r) { r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE}); if (inCall) hold(); }
  @Override public void onRequestPermissionsResult(int what, String[] names, int[] ok) {
    super.onRequestPermissionsResult(what, names, ok); if (what != MIC || waiting == null) return; PermissionRequest r = waiting; waiting = null; if (hasMic()) grant(r); else r.deny();
  }
  private void hold() { try { startForegroundService(new Intent(this, CallService.class)); } catch (RuntimeException e) { Toast.makeText(this, "This call will stop if you leave the app.", Toast.LENGTH_LONG).show(); } }
  private void setCall(boolean on) { if (inCall == on) return; inCall = on; if (on) { if (hasMic()) hold(); } else stopService(new Intent(this, CallService.class)); }
  static void hangUp() { MainActivity a = now; if (a != null) a.runOnUiThread(() -> { if (a.web != null) a.web.evaluateJavascript("hangUp()", null); a.setCall(false); }); }
  // ---------- the floating pigeon's panel ----------
  static boolean ready() { MainActivity a = now; return a != null && a.web != null && a.loaded && a.hasMic(); }
  static void page(String js, ValueCallback<String> got) { MainActivity a = now; if (a != null && a.web != null && a.loaded) a.web.evaluateJavascript(js, got); }
  /** Starts listening while another app is on screen. Only called while Prime is up. */
  static void talk() {
    MainActivity a = now; if (a == null || !ready()) return;
    boolean was = a.inCall; a.setCall(true); if (was) a.hold(); if (!front) a.web.dispatchWindowVisibilityChanged(View.VISIBLE);
    a.web.evaluateJavascript("typeof phonePanel === 'function' && phoneDo('panel-talk')", null);
  }
  /** In a call the microphone is already allowed, so you can carry on without anything coming up on screen. */
  static boolean calling() { MainActivity a = now; return ready() && a.inCall; }
  static void carryOn() {
    MainActivity a = now; if (a == null) return; if (!front) a.web.dispatchWindowVisibilityChanged(View.VISIBLE);
    a.web.evaluateJavascript("typeof phonePanel === 'function' && phoneDo('panel-talk')", null);
  }
  /** With no button in reach, a pause ends your turn, so the page needs to know you're elsewhere. */
  private void away(boolean yes) { if (web != null) web.evaluateJavascript("window.oliveAway = " + yes, null); }
  @Override protected void onStart() { super.onStart(); front = true; Bird.check(); away(false); if (birdPage) birdSettings(); handOver(); }
  @Override protected void onStop() { away(true); front = false; if (picking == null) Bird.check(); super.onStop(); }
  @Override protected void onDestroy() { leavePage(); if (now == this) now = null; super.onDestroy(); }
  @Override public void onBackPressed() { if (birdPage) fromBird(); else if (onStart || web != null) moveTaskToBack(true); else start(""); }
}