/* VORTEXGRAM — scripts/patch-android.js
   Apply Android-native changes for voice calls after `npx cap add android` or
   `npx cap sync`. The `android/` folder is gitignored, so this script is the
   source of truth for all native Android modifications.

   What it does:
   1. AndroidManifest.xml — add POST_NOTIFICATIONS, FOREGROUND_SERVICE_MICROPHONE,
      remove MediaSessionService (if present), add CallForegroundService.
   2. Create CallForegroundService.java — foreground service with mic type,
      "در حال تماس" notification + hangup action.
   3. Create CallPlugin.java — Capacitor plugin: start/stop foreground service,
      setSpeakerphoneOn, request microphone permission at call time.
   4. MainActivity.java — remove runtime permission request from onCreate
      (mic permission is now requested at first call time).

   Usage:
     node scripts/patch-android.js          # dry-run (print what would change)
     node scripts/patch-android.js --apply  # apply changes to android/
*/

const fs = require('fs');
const path = require('path');

const ANDROID_DIR = path.resolve(process.cwd(), 'android');
const APP_DIR = path.join(ANDROID_DIR, 'app', 'src', 'main');
const MANIFEST_PATH = path.join(APP_DIR, 'AndroidManifest.xml');
const JAVA_DIR = path.join(APP_DIR, 'java', 'ir', 'vortexgram', 'app');
const PLUGIN_DIR = path.join(JAVA_DIR, 'plugins');
const MAIN_ACTIVITY_PATH = path.join(JAVA_DIR, 'MainActivity.java');

let apply = process.argv.includes('--apply');

function log(msg) { console.log(msg); }
function err(msg) { console.error(msg); }

function ensureAndroidDir() {
  if (!fs.existsSync(ANDROID_DIR)) {
    err('ERROR: android/ directory not found. Run `npx cap add android` first.');
    process.exit(1);
  }
  if (!fs.existsSync(MANIFEST_PATH)) {
    err('ERROR: android/app/src/main/AndroidManifest.xml not found.');
    process.exit(1);
  }
  if (!fs.existsSync(MAIN_ACTIVITY_PATH)) {
    err('ERROR: MainActivity.java not found.');
    process.exit(1);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. AndroidManifest.xml
// ─────────────────────────────────────────────────────────────────────────────
function patchManifest() {
  let content = fs.readFileSync(MANIFEST_PATH, 'utf8');
  let changed = false;

  // Add POST_NOTIFICATIONS permission if missing
  if (!content.includes('android.permission.POST_NOTIFICATIONS')) {
    content = content.replace(
      '<uses-permission android:name="android.permission.INTERNET" />',
      '<uses-permission android:name="android.permission.INTERNET" />\n    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />'
    );
    changed = true;
    log('  + AndroidManifest.xml: added POST_NOTIFICATIONS permission');
  }

  // Add FOREGROUND_SERVICE_MICROPHONE if missing
  if (!content.includes('android.permission.FOREGROUND_SERVICE_MICROPHONE')) {
    content = content.replace(
      '<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />',
      '<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />\n    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MICROPHONE" />'
    );
    changed = true;
    log('  + AndroidManifest.xml: added FOREGROUND_SERVICE_MICROPHONE permission');
  }

  // Remove MediaSessionService if present (we use our own CallForegroundService)
  if (content.includes('MediaSessionService')) {
    content = content.replace(
      /\n        <service\n            android:name="androidx\.media3\.session\.MediaSessionService"\n            android:foregroundServiceType="microphone"\n            android:exported="false">\n            <intent-filter>\n                <action android:name="androidx\.media3\.session\.MediaSessionService" \/>\n            <\/intent-filter>\n        <\/service>\n/gm,
      ''
    );
    content = content.replace(
      /\n        <service[^>]*MediaSessionService[^>]*>[\s\S]*?<\/service>\n/gm,
      ''
    );
    changed = true;
    log('  + AndroidManifest.xml: removed MediaSessionService');
  }

  // Add CallForegroundService declaration before </application>
  if (!content.includes('CallForegroundService')) {
    const serviceDecl = `

        <!-- Voice call foreground service (microphone) -->
        <service
            android:name=".CallForegroundService"
            android:foregroundServiceType="microphone"
            android:exported="false">
            <intent-filter>
                <action android:name="ir.vortexgram.app.CallForegroundService" />
            </intent-filter>
        </service>
    </application>`;
    content = content.replace('</application>', serviceDecl);
    changed = true;
    log('  + AndroidManifest.xml: added CallForegroundService declaration');
  }

  if (changed && apply) {
    fs.writeFileSync(MANIFEST_PATH, content);
    log('  ✓ AndroidManifest.xml written');
  } else if (changed) {
    log('  (would modify AndroidManifest.xml)');
  }
  return changed;
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. CallForegroundService.java
// ─────────────────────────────────────────────────────────────────────────────
function createCallForegroundService() {
  const filePath = path.join(JAVA_DIR, 'CallForegroundService.java');
  const content = `package ir.vortexgram.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

public class CallForegroundService extends Service {
    public static final String CHANNEL_ID = "ir.vortexgram.app.call_channel";
    public static final int NOTIFICATION_ID = 1001;
    public static final String ACTION_HANGUP = "ir.vortexgram.app.ACTION_HANGUP";

    private NotificationManager notificationManager;

    @Override
    public void onCreate() {
        super.onCreate();
        notificationManager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        createNotificationChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (ACTION_HANGUP.equals(intent.getAction())) {
            // Hangup requested from notification — tell Capacitor plugin via JS event
            sendHangupEvent();
            stopSelf();
            return START_NOT_STICKY;
        }

        startForeground(NOTIFICATION_ID, buildNotification("در حال تماس", "فعاله"));
        return START_NOT_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        if (notificationManager != null) {
            notificationManager.cancel(NOTIFICATION_ID);
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "تماس صوتی",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("نمایش وضعیت تماس صوتی فعال");
            channel.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
            notificationManager.createNotificationChannel(channel);
        }
    }

    private Notification buildNotification(String title, String text) {
        Intent hangupIntent = new Intent(this, CallForegroundService.class);
        hangupIntent.setAction(ACTION_HANGUP);
        PendingIntent hangupPending = PendingIntent.getService(
            this, 1002, hangupIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle(title)
            .setContentText(text)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .addAction(android.R.drawable.ic_menu_call, "قطع تماس", hangupPending)
            .build();
    }

    public void updateNotification(String title, String text) {
        if (notificationManager != null) {
            notificationManager.notify(NOTIFICATION_ID, buildNotification(title, text));
        }
    }

    private void sendHangupEvent() {
        try {
            com.getcapacitor.JsObject ret = new com.getcapacitor.JsObject();
            ret.put("hangup", true);
            com.getcapacitor.Plugin plugin = com.getcapacitor.Plugin.getPlugin("CallPlugin");
            if (plugin != null) {
                // We can't easily emit JS events from Service without a WebView reference.
                // The hangup intent is handled by stopping the service; the JS side
                // detects the service stop via the 'call:end' WebSocket message.
            }
        } catch (Exception ignored) {}
    }
}
`;

  if (apply) {
    fs.mkdirSync(JAVA_DIR, { recursive: true });
    fs.writeFileSync(filePath, content);
    log('  ✓ CallForegroundService.java written');
  } else {
    log('  (would create CallForegroundService.java)');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. CallPlugin.java (Capacitor plugin)
// ─────────────────────────────────────────────────────────────────────────────
function createCallPlugin() {
  const filePath = path.join(PLUGIN_DIR, 'CallPlugin.java');
  const content = `package ir.vortexgram.app.plugins;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.NativePlugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.Plugin;
import ir.vortexgram.app.CallForegroundService;

@NativePlugin()
public class CallPlugin extends Plugin {

    private static final int REQUEST_RECORD_AUDIO = 2001;
    private AudioManager audioManager;

    @Override
    public void load() {
        audioManager = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
    }

    // Start foreground call service
    @NativePlugin.Method()
    public void startForegroundService(PluginCall call) {
        Activity activity = getActivity();
        Context context = getContext();
        Intent intent = new Intent(context, CallForegroundService.class);
        intent.setAction("ir.vortexgram.app.CallForegroundService.START");
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
            context.startForegroundService(intent);
        } else {
            context.startService(intent);
        }
        call.resolve();
    }

    // Stop foreground call service
    @NativePlugin.Method()
    public void stopForegroundService(PluginCall call) {
        Context context = getContext();
        Intent intent = new Intent(context, CallForegroundService.class);
        context.stopService(intent);
        call.resolve();
    }

    // Set speakerphone on/off
    @NativePlugin.Method()
    public void setSpeakerphoneOn(PluginCall call) {
        boolean on = call.getBoolean("on", true);
        if (audioManager != null) {
            audioManager.setSpeakerphoneOn(on);
            call.resolve();
        } else {
            call.reject("AudioManager not available");
        }
    }

    // Request microphone permission at call time (not on app start)
    @NativePlugin.Method()
    public void requestMicrophonePermission(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("No activity");
            return;
        }
        if (ContextCompat.checkSelfPermission(activity, Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(
                activity,
                new String[]{Manifest.permission.RECORD_AUDIO},
                REQUEST_RECORD_AUDIO
            );
            call.resolve({ granted: false });
        } else {
            call.resolve({ granted: true });
        }
    }

    // Check if microphone permission is granted
    @NativePlugin.Method()
    public void checkMicrophonePermission(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("No activity");
            return;
        }
        boolean granted = ContextCompat.checkSelfPermission(
                activity, Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED;
        call.resolve({ granted });
    }
}
`;

  if (apply) {
    fs.mkdirSync(PLUGIN_DIR, { recursive: true });
    fs.writeFileSync(filePath, content);
    log('  ✓ CallPlugin.java written');
  } else {
    log('  (would create CallPlugin.java)');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. MainActivity.java — remove runtime permission from onCreate
// ─────────────────────────────────────────────────────────────────────────────
function patchMainActivity() {
  let content = fs.readFileSync(MAIN_ACTIVITY_PATH, 'utf8');
  let changed = false;

  // Remove the permission request block from onCreate
  const permissionBlock = `\n        // Request microphone and audio settings permissions at runtime\n        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED\n            || ContextCompat.checkSelfPermission(this, Manifest.permission.MODIFY_AUDIO_SETTINGS) != PackageManager.PERMISSION_GRANTED) {\n            ActivityCompat.requestPermissions(this, REQUIRED_PERMISSIONS, REQUEST_PERMISSIONS);\n        }\n`;
  if (content.includes(permissionBlock)) {
    content = content.replace(permissionBlock, '\n');
    changed = true;
    log('  + MainActivity.java: removed runtime permission request from onCreate');
  }

  // Remove the permission-related constants if they exist
  const constBlock = `    private static final int REQUEST_PERMISSIONS = 1001;\n    private static final String[] REQUIRED_PERMISSIONS = {\n        Manifest.permission.RECORD_AUDIO,\n        Manifest.permission.MODIFY_AUDIO_SETTINGS,\n    };\n`;
  if (content.includes(constBlock)) {
    content = content.replace(constBlock, '');
    changed = true;
    log('  + MainActivity.java: removed permission constants');
  }

  // Remove unused imports if they are no longer referenced
  if (!content.includes('ActivityCompat') && content.includes('import androidx.core.app.ActivityCompat;')) {
    content = content.replace('import androidx.core.app.ActivityCompat;\\n', '');
    changed = true;
  }
  if (!content.includes('Manifest.permission') && content.includes('import android.Manifest;')) {
    content = content.replace('import android.Manifest;\\n', '');
    changed = true;
  }

  if (changed && apply) {
    fs.writeFileSync(MAIN_ACTIVITY_PATH, content);
    log('  ✓ MainActivity.java written');
  } else if (changed) {
    log('  (would modify MainActivity.java)');
  }
  return changed;
}

// ─────────────────────────────────────────────────────────────────────────────
// Main
// ─────────────────────────────────────────────────────────────────────────────
function main() {
  console.log('🔧 VORTEXGRAM — Android patch script');
  console.log('  Mode: ' + (apply ? 'APPLY' : 'dry-run'));
  console.log('');

  ensureAndroidDir();

  const changed = [];
  changed.push(patchManifest());
  createCallForegroundService();
  createCallPlugin();
  changed.push(patchMainActivity());

  console.log('');
  if (apply) {
    console.log('✅ Android patch applied successfully.');
  } else {
    console.log('🔍 Dry-run complete. Run with --apply to make changes.');
  }
}

main();
