package in.crashtocare.ride;

import android.app.*;
import android.content.*;
import android.hardware.*;
import android.location.*;
import android.media.*;
import android.os.*;
import android.speech.tts.TextToSpeech;
import java.util.Locale;

/** Sensor and GPS callbacks are serialised on the main looper. */
public final class Ride extends Service implements SensorEventListener, LocationListener {
    static final String START="ride", STOP="stop", CANCEL="cancel";
    static Ride active;
    static String failure="";
    static final String RECORD="record", STORE="local_field_report", SUMMARY="summary";
    private FieldReport report;
    private BatteryManager battery;
    private KeyguardManager keyguard;
    private PowerManager power;
    private long nextSave;

    private int percent(){return battery.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);}
    private void observeDevice(){
        report.device(now(),keyguard.isDeviceLocked(),!power.isInteractive(),battery.isCharging());
    }
    String reportText(boolean done){return report==null?null:report.summary(now(),percent(),done);}
    private void saveReport(boolean done){
        getSharedPreferences(STORE,MODE_PRIVATE).edit().putString(SUMMARY,reportText(done)).apply();
    }
    private final Runnable monitor=new Runnable(){
        public void run(){
            if(active!=Ride.this || report==null)return;
            observeDevice();
            if(now()>=nextSave){
                saveReport(false);
                nextSave=now()+15000;
            }
            handler.postDelayed(this,1000);
        }
    };
    private final Handler handler=new Handler(Looper.getMainLooper());
    final Countdown countdown=new Countdown();
    boolean urgent;
    Location position;
    long lastMotion=-1;
    private Detector detector=new Detector();
    private LocationManager gps;
    private SensorManager sensors;
    private NotificationManager notifications;
    private PowerManager.WakeLock lock;
    private TextToSpeech voice;
    private ToneGenerator tone;
    private Vibrator vibration;
    private boolean ready;
    private int lastSecond=-1, repeats;
    private static final int RIDE_ID=71, ALERT_ID=72;

    public IBinder onBind(Intent intent) { return null; }
    static long now() { return SystemClock.elapsedRealtime(); }
    public void onCreate() {
        super.onCreate();
        notifications=getSystemService(NotificationManager.class);
        notifications.createNotificationChannel(new NotificationChannel("ride","Ride monitoring",NotificationManager.IMPORTANCE_LOW));
        notifications.createNotificationChannel(new NotificationChannel("help","Possible crash",NotificationManager.IMPORTANCE_HIGH));
        gps=getSystemService(LocationManager.class);
        sensors=getSystemService(SensorManager.class);
        vibration=getSystemService(Vibrator.class);
    }

    private Notification message(boolean alert,String title,String text) {
        PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class),PendingIntent.FLAG_IMMUTABLE);
        String action=alert?CANCEL:STOP;
        PendingIntent button=PendingIntent.getService(this,alert?2:1,new Intent(this,Ride.class).setAction(action),PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this,alert?"help":"ride")
            .setSmallIcon(R.drawable.pulse).setContentTitle(title).setContentText(text)
            .setContentIntent(open).setVisibility(Notification.VISIBILITY_PRIVATE)
            .setCategory(alert?Notification.CATEGORY_ALARM:Notification.CATEGORY_SERVICE)
            .setOngoing(true).setOnlyAlertOnce(true)
            .addAction(new Notification.Action.Builder(null,alert?"I'm OK":"Stop ride",button).build())
            .build();
    }
    public int onStartCommand(Intent intent,int flags,int startId) {
        String action=intent==null?null:intent.getAction();
        if (STOP.equals(action)) {
            if (!urgent && !countdown.pending()) stopSelf();
            return START_NOT_STICKY;
        }
        if (CANCEL.equals(action)) {
            if (active==this) resetAlert(); else stopSelf();
            return START_NOT_STICKY;
        }
        if (active==this) return START_NOT_STICKY;
        if (!START.equals(action)) { stopSelf(); return START_NOT_STICKY; }
        failure="";
        try {
            startForeground(RIDE_ID,message(false,"Ride monitoring","Motion and GPS active · No automatic emergency calling"));
            if (!notifications.areNotificationsEnabled() || notifications.getNotificationChannel("help").getImportance()==0)
                throw new IllegalStateException("Enable crash notifications in Android settings.");
            if (gps==null || !gps.isProviderEnabled(LocationManager.GPS_PROVIDER))
                throw new IllegalStateException("Turn on GPS, then start again.");
            Sensor sensor=sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
            if (sensor==null || !sensors.registerListener(this,sensor,20000))
                throw new IllegalStateException("No accelerometer available.");
            gps.requestLocationUpdates(LocationManager.GPS_PROVIDER,1000,0,this);
            lock=getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"CrashToCare:Ride");
            lock.acquire();
            active=this;
        } catch (RuntimeException ex) {
            failure=ex instanceof IllegalStateException ? ex.getMessage() : "Ride unavailable. Check precise location and notification permissions.";
            stopSelf();
            return START_NOT_STICKY;
        }
        if(intent.getBooleanExtra(RECORD,false)){
            battery=getSystemService(BatteryManager.class);
            keyguard=getSystemService(KeyguardManager.class);
            power=getSystemService(PowerManager.class);
            report=new FieldReport(now(),percent());
            monitor.run();
        }
        try { tone=new ToneGenerator(AudioManager.STREAM_ALARM,75); } catch (RuntimeException ignored) {}
        try {
            voice=new TextToSpeech(this,status->{
                if (status==TextToSpeech.SUCCESS && voice!=null) {
                    ready=voice.setLanguage(new Locale("en","IN"))>=0 || voice.setLanguage(Locale.ENGLISH)>=0;
                }
            });
        } catch (RuntimeException ignored) {}
        return START_NOT_STICKY;
    }
    public void onLocationChanged(Location l) {
        if(active!=this)return;
        position=new Location(l);
        if(report!=null)report.fix(l.getElapsedRealtimeNanos()/1000000L,l.hasSpeed(),l.hasAccuracy()?l.getAccuracy():Double.NaN);
        if (l.hasSpeed()) detector.speed(l.getElapsedRealtimeNanos()/1000000L,l.getSpeed()*3.6);
    }
    public void onProviderDisabled(String provider) { position=null; }
    public void onProviderEnabled(String provider) {}
    public void onStatusChanged(String provider,int status,Bundle extras) {}
    public void onAccuracyChanged(Sensor sensor,int accuracy) {}
    public void onSensorChanged(SensorEvent event) {
        if (active!=this) return;
        lastMotion=event.timestamp/1000000L;
        if(report!=null)report.motion(lastMotion,now());
        if (urgent || countdown.pending() || now()-lastMotion>1000) return;
        float[] v=event.values;
        double g=Math.sqrt(v[0]*v[0]+v[1]*v[1]+v[2]*v[2])/SensorManager.GRAVITY_EARTH;
        if (detector.sample(lastMotion,g)) {
            if(report!=null)report.alarm();
            countdown.begin(now());
            lastSecond=-1;
            tick.run();
        }
    }
    private void signal() {
        try { if (tone!=null) tone.startTone(ToneGenerator.TONE_PROP_BEEP,300); } catch (RuntimeException ignored) {}
        try { if (vibration!=null) vibration.vibrate(VibrationEffect.createOneShot(350,VibrationEffect.DEFAULT_AMPLITUDE)); } catch (RuntimeException ignored) {}
    }
    private final Runnable tick=new Runnable() {
        public void run() {
            if (active!=Ride.this || !countdown.pending()) return;
            long t=now();
            if (countdown.expire(t)) {
                urgent=true;
                notifications.notify(ALERT_ID,message(true,"Help needed · Tap to open SOS","No call placed. Ask someone to call 112."));
                repeats=0;
                ask.run();
                return;
            }
            int seconds=countdown.seconds(t);
            if (seconds!=lastSecond) {
                lastSecond=seconds;
                if (seconds%2==0) signal();
                if (seconds==20 || seconds%5==0)
                    notifications.notify(ALERT_ID,message(true,"Possible crash · "+seconds+" seconds","Cancel if safe. No automatic phone call."));
            }
            handler.postDelayed(this,200);
        }
    };
    private final Runnable ask=new Runnable() {
        public void run() {
            if (!urgent || countdown.awaitingConfirmation() || active!=Ride.this) return;
            signal();
            if (ready && voice!=null) voice.speak("Possible crash. Please help. Call one one two. No call has been made by this app.",TextToSpeech.QUEUE_FLUSH,null,"help");
            if (++repeats<5) handler.postDelayed(this,12000);
        }
    };
    void silence() {
        handler.removeCallbacks(ask);
        if (voice!=null) voice.stop();
        if (tone!=null) tone.stopTone();
        if (vibration!=null) vibration.cancel();
    }
    // ACTION_DIAL confirms only that a dialler opened. Keep the incident visible.
    void diallerOpened() {
        if (!urgent && !countdown.pending()) return;
        countdown.handOff();
        urgent=true;
        handler.removeCallbacks(tick);
        silence();
        notifications.notify(ALERT_ID,message(true,"SOS still open","Call status unknown. Tap to review or dismiss."));
    }
    void resetAlert() {
        countdown.cancel();
        urgent=false;
        handler.removeCallbacks(tick);
        silence();
        notifications.cancel(ALERT_ID);
        detector=new Detector();
    }
    public void onDestroy() {
        handler.removeCallbacks(monitor);
        if(report!=null){observeDevice();saveReport(true);}
        active=null;
        resetAlert();
        if (gps!=null) gps.removeUpdates(this);
        if (sensors!=null) sensors.unregisterListener(this);
        if (lock!=null && lock.isHeld()) lock.release();
        if (voice!=null) { voice.shutdown(); voice=null; }
        if (tone!=null) tone.release();
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }
}
