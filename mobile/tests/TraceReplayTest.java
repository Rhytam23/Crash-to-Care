package in.crashtocare.ride;

import java.io.*;
import java.util.List;

public class TraceReplayTest {
    static final String HEADER = "time_ms,g,speed_kmh,label\n";

    static TraceReplay.Result run(String text) throws IOException {
        return TraceReplay.replay(new BufferedReader(new StringReader(text)));
    }

    static void check(boolean value) {
        if (!value) throw new AssertionError("Unexpected replay result");
    }

    public static void main(String[] args) throws IOException {
        StringBuilder csv = new StringBuilder(HEADER);
        for (int t = 0; t <= 6000; t += 20) {
            String speed = t == 0 ? "45" : t == 2000 ? "0" : "";
            csv.append(100000 + t).append(t == 1000 ? ",8," : ",1,").append(speed).append(",unknown\n");
        }
        String trace = csv.toString();
        var result = run(trace);
        check(result.alerts().equals(List.of(5000L)) && result.samples() == 301 && result.fixes() == 2);
        check(result.equals(run(trace.replace("unknown", "staged_impact"))));
        check(run(trace.replace(",45,", ",,")).alerts().isEmpty());
        check(run(trace.replace(",8,", ",1,")).alerts().isEmpty());
        check(run(trace.replace(",0,", ",40,")).alerts().isEmpty());
        var gap = run(trace.substring(0,trace.indexOf("101020,")) + trace.substring(trace.indexOf("103000,")));
        check(gap.gaps() == 1 && gap.alerts().isEmpty());
        for (String bad : List.of("wrong header", HEADER, HEADER+"0,1,,\n0,2,,",
                HEADER+"0,1,,\n1,NaN,,", HEADER+"0,1,,\n1,2,-1,")) {
            try { run(bad); throw new AssertionError("Accepted invalid CSV"); }
            catch (IOException expected) { /* Invalid input must stop the run. */ }
        }
        System.out.println("PASS Android detector CSV replay, speed, labels, gaps and malformed records (synthetic)");
    }
}
