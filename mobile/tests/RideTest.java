package in.crashtocare.ride;

public class RideTest {
    static int passed;
    static void check(boolean ok,String description) {
        if(!ok)throw new AssertionError(description);
        System.out.println("PASS "+description);
        passed++;
    }
    static int trace(double before,double after,double peak,boolean moving,boolean skip) {
        Detector d=new Detector();
        if (before>=0) d.speed(0,before);
        int count=0;
        for(int t=0;t<=7000;t+=20) {
            if(skip && t>=2000 && t<4100) continue;
            if(t>0 && t%1000==0 && after>=0)d.speed(t,after);
            if(d.sample(t,t==0?peak:moving?(t%40==0?0.4:1.6):1))count++;
        }
        return count;
    }
    public static void main(String[] args)throws Exception {
        if(args.length>0 && args[0].equals("post")) {
            System.out.print(args.length>1 ? Practice.submit(false,Integer.parseInt(args[1])) : Practice.submit(false));return;
        }
        check(trace(45,0,9,false,false)==1,"impact then stopped triggers once");
        check(trace(45,30,6,false,false)==0,"continued ride");
        check(trace(0,0,6,false,false)==0,"stationary phone drop");
        check(trace(-1,-1,9,false,false)==0,"no speed");
        check(trace(45,0,3.9,false,false)==0,"below impact threshold");
        check(trace(45,0,8,true,false)==0,"still moving");
        check(trace(45,0,9,false,true)==0,"interrupted samples");
        check(trace(14,0,9,false,false)==0,"below speed threshold");
        check(trace(15,5,4,false,false)==1,"threshold boundaries");
        check(trace(35,0,5.5,false,false)==1,"known false positive: pothole followed by stop");
        Countdown c=new Countdown();
        c.begin(500);
        check(c.seconds(500)==20 && !c.expire(20499),"countdown does not expire early");
        c.cancel();
        check(!c.expire(20999),"cancellation");
        c.begin(22000);c.begin(23000);
        check(c.expire(42000)&&!c.expire(42001),"deadline fires once");
        c.begin(50000);
        c.handOff();
        check(c.awaitingConfirmation() && !c.expire(71000),"opening dialler silences countdown without dismissing SOS");
        c.begin(80000);
        check(!c.pending() && c.awaitingConfirmation(),"SOS remains visible until acknowledged");
        c.cancel();
        c.begin(85000);
        check(!c.awaitingConfirmation() && c.expire(105000),"explicit dismissal permits a new incident");
        check(Practice.BODY.contains("\"simulated\":true")&&!Practice.BODY.contains("location"),"fixed drill only");
        FieldReport report=new FieldReport(1000,89);
        report.device(1000,false,false,false);
        report.motion(1010,1011);
        report.device(2000,true,true,false);
        report.motion(2010,2015);
        report.motion(2030,3500);
        report.fix(900,true,1);
        report.fix(2100,true,6);
        report.fix(2120,false,Double.NaN);
        report.device(6000,false,false,true);
        report.alarm();
        String note=report.summary(6100,88,true);
        check(note.contains("Device locked: 4.0 s · Timely samples: 1"),"locked sampling excludes delayed deliveries");
        check(note.contains("Screen non-interactive: 4.0 s"),"screen state duration");
        check(note.contains("Motion samples: 3 · Over 1 s late: 1"),"late delivery count");
        check(note.contains("Gaps over 1 s: 1 · Total: 4.1 s"),"tail gap at ride end");
        check(note.contains("GPS fixes: 2 · With speed: 1"),"GPS coverage excludes old fixes");
        check(note.contains("estimate: 6.0 m"),"missing accuracy excluded");
        check(note.contains("89% to 88% · Charging observed"),"battery readings and charging warning");
        check(note.contains("Possible crash alerts: 1"),"alert count");
        FieldReport empty=new FieldReport(0,-1);
        check(empty.summary(5000,101,false).contains("Checkpoint only"),"incomplete recording identified");
        check(empty.summary(5000,101,false).contains("First motion: none"),"no readings reported explicitly");
        check(empty.summary(5000,101,false).contains("unknown to unknown"),"missing battery readings");
        for(RideScreen page:RideScreen.values()){
            check(page.visible(true,true,false)==RideScreen.RIDE,"SOS takes priority over "+page.label);
        }
        check(RideScreen.PRACTICE.visible(false,true,false)==RideScreen.RIDE,"practice blocked on ride");
        check(RideScreen.SETUP.visible(false,false,true)==RideScreen.PRACTICE,"drill stays visible");
        check(RideScreen.SETUP.visible(false,true,false)==RideScreen.SETUP,"contact setup accessible on ride");
        check(RideScreen.headline(false,false,false,false).equals("Before you ride"),"idle prompt");
        check(RideScreen.headline(true,false,true,true).equals("Waiting for motion"),"stale motion warning");
        check(RideScreen.headline(true,true,false,false).equals("Waiting for GPS"),"no fix warning");
        check(RideScreen.headline(true,true,true,false).equals("Waiting for speed"),"no speed warning");
        check(RideScreen.headline(true,true,true,true).equals("Monitoring ride"),"active sensors");
        System.out.println(passed+" checks passed");
    }
}
