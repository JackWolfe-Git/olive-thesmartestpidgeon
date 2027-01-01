package app.olive;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.os.*;

/** Runs only during a call. It tells Android a call is on, so the microphone stays open while you use other apps. */
public class CallService extends Service {
  static final String HANG_UP = "app.olive.HANG_UP";
  private PowerManager.WakeLock awake;

  @Override public IBinder onBind(Intent i) { return null; }

  @Override public int onStartCommand(Intent i, int flags, int id) {
    if (i != null && HANG_UP.equals(i.getAction())) { MainActivity.hangUp(); stopSelf(); return START_NOT_STICKY; }
    NotificationManager m = getSystemService(NotificationManager.class);
    m.createNotificationChannel(new NotificationChannel("call", "Calls with Olive", NotificationManager.IMPORTANCE_LOW));
    PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
    PendingIntent end = PendingIntent.getService(this, 1, new Intent(this, CallService.class).setAction(HANG_UP), PendingIntent.FLAG_IMMUTABLE);
    Notification n = new Notification.Builder(this, "call").setSmallIcon(R.drawable.bird).setContentTitle("On a call with Olive")
      .setContentText("Pause for a few seconds and Olive answers.").setContentIntent(open).setOngoing(true).setUsesChronometer(true)
      .setCategory(Notification.CATEGORY_CALL).addAction(new Notification.Action.Builder(null, "Hang up", end).build()).build();
    int kind = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK;
    if (Build.VERSION.SDK_INT >= 30) kind |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
    try { startForeground(1, n, kind); }
    catch (RuntimeException e) { try { startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK); } catch (RuntimeException e2) { stopSelf(); return START_NOT_STICKY; } } // no microphone in the background, but Olive can finish talking
    if (awake == null) { awake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "olive:call"); awake.acquire(3 * 60 * 60 * 1000L); }
    return START_NOT_STICKY;
  }

  @Override public void onTaskRemoved(Intent i) { stopSelf(); }
  @Override public void onDestroy() { if (awake != null && awake.isHeld()) awake.release(); awake = null; super.onDestroy(); }
}