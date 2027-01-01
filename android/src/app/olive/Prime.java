package app.olive;

import android.app.Activity;
import android.os.*;
import android.view.*;

/**
 * Invisible, and gone in half a second. Android only lets the microphone start while the app has something on screen,
 * so this is what lets you start talking from the floating pigeon without opening Olive.
 */
public class Prime extends Activity {
  private boolean done;
  /** One dot in a corner, with no dimming or animation, so the app underneath doesn't flash. */
  @Override protected void onCreate(Bundle saved) {
    super.onCreate(saved); overridePendingTransition(0, 0); Window w = getWindow();
    w.clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND); w.addFlags(WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE); w.setGravity(Gravity.TOP | Gravity.START); w.setLayout(1, 1);
  }
  @Override public void finish() { super.finish(); overridePendingTransition(0, 0); }
  @Override protected void onResume() {
    super.onResume(); if (done) return; done = true;
    MainActivity.talk();
    new Handler(Looper.getMainLooper()).postDelayed(this::finish, 500);
  }
}
