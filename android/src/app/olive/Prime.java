package app.olive;

import android.app.Activity;
import android.os.*;

/**
 * Invisible, and gone in half a second. Android only lets the microphone start while the app has something on screen,
 * so this is what lets you start talking from the floating pigeon without opening Olive.
 */
public class Prime extends Activity {
  private boolean done;
  @Override protected void onResume() {
    super.onResume(); if (done) return; done = true;
    MainActivity.talk();
    new Handler(Looper.getMainLooper()).postDelayed(this::finish, 500);
  }
}
