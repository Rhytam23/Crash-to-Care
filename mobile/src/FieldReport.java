package in.crashtocare.ride;

import java.util.Locale;

/** Aggregates only. All times are elapsed milliseconds, never wall-clock times. */
final class FieldReport {
    private final long start;
    private final int initialBattery;
    private long last, samples, first=-1, gaps, largest, missingMs, late;
    private long lockedSamples, screenOffSamples, gps, speeds, accuracyCount, firstFix=-1;
    private long tick, lockedMs, screenOffMs;
    private boolean locked, screenOff, charging;
    private double accuracySum;
    private int alarms;

    FieldReport(long start, int battery) {
        this.start=start;
        tick=start;
        last=start;
        initialBattery=battery;
    }

    void device(long now,boolean isLocked,boolean isScreenOff,boolean chargingNow) {
        if(now<tick)return;
        if(locked) lockedMs+=now-tick;
        if(screenOff) screenOffMs+=now-tick;
        charging|=chargingNow;
        locked=isLocked;
        screenOff=isScreenOff;
        tick=now;
    }

    void motion(long timestamp,long delivered) {
        if(timestamp<start || timestamp<last || timestamp>delivered)return;
        if(first<0)first=timestamp;
        long gap=timestamp-last;
        largest=Math.max(largest,gap);
        if(gap>1000){gaps++;missingMs+=gap;}
        last=timestamp;
        samples++;
        if(delivered-timestamp>1000){late++;return;}
        if(locked)lockedSamples++;
        if(screenOff)screenOffSamples++;
    }

    void fix(long timestamp,boolean speed,double accuracy) {
        if(timestamp<start)return;
        if(firstFix<0)firstFix=timestamp;
        gps++;
        if(speed)speeds++;
        if(Double.isFinite(accuracy)&&accuracy>=0){accuracySum+=accuracy;accuracyCount++;}
    }
    void alarm(){alarms++;}

    private static String secs(long ms){return String.format(Locale.US,"%.1f s",ms/1000.0);}
    private static String pct(int n){return n>=0&&n<=100?n+"%":"unknown";}

    String summary(long end,int battery,boolean finished) {
        long tail=Math.max(0,end-last),duration=Math.max(0,end-start);
        long gapCount=gaps+(tail>1000?1:0);
        long gapTime=missingMs+(tail>1000?tail:0);
        String accuracy=accuracyCount==0?"unknown":String.format(Locale.US,"%.1f m",accuracySum/accuracyCount);
        return "Crash-to-Care · "+(finished?"Stopped ride":"Checkpoint only")+
            "\nDuration: "+secs(duration)+
            "\nMotion samples: "+samples+" · Over 1 s late: "+late+
            "\nFirst motion: "+(first<0?"none":secs(first-start))+
            "\nGaps over 1 s: "+gapCount+" · Total: "+secs(gapTime)+
            "\nLongest interval: "+secs(Math.max(largest,tail))+
            "\nDevice locked: "+secs(lockedMs)+" · Timely samples: "+lockedSamples+
            "\nScreen non-interactive: "+secs(screenOffMs)+" · Timely samples: "+screenOffSamples+
            "\nGPS fixes: "+gps+" · With speed: "+speeds+
            "\nFirst GPS fix: "+(firstFix<0?"none":secs(firstFix-start))+
            "\nMean GPS accuracy estimate: "+accuracy+
            "\nBattery: "+pct(initialBattery)+" to "+pct(battery)+(charging?" · Charging observed":"")+
            "\nPossible crash alerts: "+alarms+
            "\nDevice-wide battery levels. Lock state sampled about once per second. No crash labels.";
    }
}
