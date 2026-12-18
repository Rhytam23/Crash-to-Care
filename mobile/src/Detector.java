package in.crashtocare.ride;

import java.util.ArrayDeque;

/**
 * Monotonic milliseconds, km/h and total acceleration in g. Prototype thresholds,
 * tuned only on synthetic data. Mirrors public/detector-core.js; mobile/test.ps1
 * checks that both reach the same decision on 10,000 synthetic clips.
 * v1 is the original rule set; v2 (default) adds the sample-coverage, speed-sanity
 * and cooldown rules described in detector-core.js.
 */
final class Detector {
    private static final class Fix {
        final long t;
        final double speed;
        Fix(long t, double speed) { this.t=t; this.speed=speed; }
    }
    private final ArrayDeque<Fix> speeds = new ArrayDeque<>();
    private final boolean v2;
    private final double stillGpsLost, maxSpeed;
    private final int minSamples;
    private final long cooldownMs;
    private boolean open, cooling;
    private long impact, last=-1, cooldownUntil;
    private double peak, pre, mean, m2;
    private int count;
    /** Evidence score 0-100 for the latest alert (not a probability). 0 if none. */
    double confidence;
    /** Plain-language reasons for the latest decision. */
    String reasons="";

    Detector() { this(true); }
    Detector(boolean v2) {
        this.v2=v2;
        stillGpsLost=0.25;
        minSamples=v2?25:5;
        maxSpeed=v2?250:Double.POSITIVE_INFINITY;
        cooldownMs=v2?10000:0;
    }

    void speed(long t, double kmh) {
        if (!Double.isFinite(kmh) || kmh<0 || (!speeds.isEmpty() && speeds.getLast().t>t)) return;
        speeds.add(new Fix(t, kmh));
        prune(t);
    }
    private void prune(long t) {
        while (!speeds.isEmpty() && speeds.getFirst().t<t-15000) speeds.removeFirst();
    }
    private double recentMax(long t) {
        double m=0;
        for (Fix f:speeds) if (f.t<=t && f.t>=t-5000 && f.speed>m) m=f.speed;
        return m;
    }
    boolean sample(long t, double g) {
        if (!Double.isFinite(g) || g<0 || (last>=0 && t<=last)) return false;
        if (last>=0 && t-last>1000 && open) open=false;
        last=t;
        prune(t);
        if (cooling) {
            if (t<cooldownUntil) return false;
            cooling=false;
        }
        if (!open) {
            if (g>=4) {
                double p=recentMax(t);
                if (p>=15 && p<=maxSpeed) {
                    open=true;
                    impact=t;
                    peak=g;
                    pre=p;
                    mean=0;
                    m2=0;
                    count=0;
                }
            }
            return false;
        }
        if (g>peak) peak=g;
        if (t-impact>=1000) {
            double d=g-mean;
            mean+=d/++count;
            m2+=d*(g-mean);
        }
        if (t-impact<4000) return false;
        return decide(t);
    }
    private boolean decide(long t) {
        open=false;
        Fix latest=null;
        for (Fix f:speeds) if (f.t<=t) latest=f;
        boolean fresh=latest!=null && t-latest.t<=3000;
        double sd=count>=1?Math.sqrt(m2/count):Double.POSITIVE_INFINITY;
        double limit=fresh?0.25:stillGpsLost;
        boolean ok=count>=minSamples && sd<limit && !(fresh && latest.speed>5);
        confidence=0;
        if (ok) {
            double score=peak>=9?25:peak>=6?18:10;
            score+=pre>=40?20:pre>=25?14:8;
            if (fresh && latest.speed<=5) score+=25;
            score+=Math.round(30*Math.max(0,Math.min(1,(limit-sd)/limit)));
            confidence=Math.min(100,score);
            reasons=(fresh?"GPS confirms the stop. ":"No fresh GPS fix, stricter stillness limit. ")+"Phone stayed still.";
            if (cooldownMs>0) { cooling=true; cooldownUntil=t+cooldownMs; }
        } else reasons="Not confirmed as a crash.";
        return ok;
    }
}
