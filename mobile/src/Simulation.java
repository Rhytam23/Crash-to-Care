package in.crashtocare.ride;

/** Deterministic, invented stress inputs. No sensors, permissions or network. */
final class Simulation {
    static final String[] NAMES={"Motorcycle collision","Car collision","Collision / no response",
        "Collision / network outage","Highway cruising","Speed breaker","Pothole","Sudden braking",
        "Phone drop","Pothole then stop"};
    static final int IMPACT=3000, END=9000, STEP=20;
    final int kind, speed;
    final double peak, vibration;
    final boolean stopped, lostGps;
    final Detector detector=new Detector();
    private int seed, next;
    int alert=-1;
    double g,kmh;

    private int pick(int n){
        seed^=seed<<13;
        seed^=seed>>>17;
        seed^=seed<<5;
        return (seed>>>1)%n;
    }

    // Negative trial selects the fixed demonstration. Trial IDs start at zero.
    Simulation(int kind,int trial){
        this.kind=kind;
        boolean demo=trial<0, crash=kind<4;
        seed=20271209+trial;
        speed=kind==8?0:demo?60:10+pick(91);
        double spike=demo?8:(250+pick(951))/100.0;
        if(kind==4)spike=1.1;
        if(kind==5)spike=demo?2.2:(130+pick(211))/100.0;
        if(kind==7)spike=demo?1.6:(100+pick(131))/100.0;
        peak=spike;
        stopped=crash || kind>=7;
        lostGps=!demo && pick(10)==0;
        vibration=demo?(stopped?.03:.18):(stopped?pick(60):10+pick(60))/100.0;
    }

    void advance(int until){
        while(next<=until && next<=END){
            int t=next;
            next+=STEP;
            double after=stopped?0:kind==5?speed*.45:speed;
            kmh=speed+(after-speed)*Math.min(1,Math.max(0,(t-IMPACT+400)/800.0));
            if(t%1000==0 && !(lostGps && t>=IMPACT))detector.speed(t,kmh);
            double noise=(pick(2001)-1000)/1000.0;
            g=t==IMPACT?peak:1+noise*(t<IMPACT?.08:vibration);
            if(detector.sample(t,g) && alert<0)alert=t;
        }
    }
}
