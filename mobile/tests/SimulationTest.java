package in.crashtocare.ride;

public final class SimulationTest {
    public static void main(String[] args) {
        for(int k=0;k<Simulation.NAMES.length;k++){
            Simulation s=new Simulation(k,-1);
            s.advance(6999);
            if(s.alert!=-1)throw new AssertionError("Early alert");
            s.advance(Simulation.END);
            if(s.alert!=((k<4||k==9)?7000:-1))throw new AssertionError(Simulation.NAMES[k]);
        }
        StringBuilder bits=new StringBuilder();
        int tp=0,fn=0,fp=0,tn=0;
        for(int i=0;i<10000;i++){
            Simulation s=new Simulation(i%10,i);
            s.advance(Simulation.END);
            boolean hit=s.alert>=0;
            bits.append(hit?'1':'0');
            if(s.kind<4){if(hit)tp++;else fn++;}
            else if(hit)fp++;else tn++;
        }
        if(args.length>0 && "bits".equals(args[0]))System.out.print(bits);
        else System.out.println("Android synthetic clips: TP="+tp+" FN="+fn+" FP="+fp+" TN="+tn);
    }
}
