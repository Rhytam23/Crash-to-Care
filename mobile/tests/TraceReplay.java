package in.crashtocare.ride;

import java.io.*;
import java.nio.file.*;
import java.util.*;

/** Offline desktop replay. One independent clip per file. Labels never enter Detector. */
public final class TraceReplay {
    record Result(int samples, int fixes, int gaps, long durationMs, List<Long> alerts) {}

    static Result replay(BufferedReader input) throws IOException {
        String header = input.readLine();
        if (header == null || !header.replace("\uFEFF", "").trim().equals("time_ms,g,speed_kmh,label"))
            throw new IOException("Expected time_ms,g,speed_kmh,label");
        Detector detector = new Detector();
        List<Long> alerts = new ArrayList<>();
        long start = -1, last = -1;
        int samples = 0, fixes = 0, gaps = 0, line = 1;
        for (String row; (row = input.readLine()) != null;) {
            line++;
            if (row.isBlank()) continue;
            String[] fields = row.split(",", -1);
            try {
                if (fields.length != 4) throw new IllegalArgumentException();
                double raw = Double.parseDouble(fields[0]);
                if (!Double.isFinite(raw) || raw < 0 || raw >= Long.MAX_VALUE)
                    throw new IllegalArgumentException();
                long time = (long) raw;
                double g = Double.parseDouble(fields[1]);
                if (time <= last || !Double.isFinite(g) || g < 0) throw new IllegalArgumentException();
                if (start < 0) start = time;
                if (last >= 0 && time - last > 1000) gaps++;
                last = time;
                if (!fields[2].isBlank()) {
                    double speed = Double.parseDouble(fields[2]);
                    if (!Double.isFinite(speed) || speed < 0) throw new IllegalArgumentException();
                    detector.speed(time, speed);
                    fixes++;
                }
                if (detector.sample(time, g)) alerts.add(time - start);
                samples++;
            } catch (IllegalArgumentException bad) {
                throw new IOException("Invalid values or non-increasing milliseconds at line " + line, bad);
            }
        }
        if (samples < 2) throw new IOException("Need at least two motion samples");
        return new Result(samples, fixes, gaps, last - start, alerts);
    }

    public static void main(String[] args) throws IOException {
        if (args.length == 0) throw new IllegalArgumentException("Pass one or more sensor CSV files");
        int clip = 0;
        for (String file : args) {
            try (BufferedReader input = Files.newBufferedReader(Path.of(file))) {
                Result r = replay(input);
                System.out.printf("Clip %d | %d ms | %d samples | %d speed fixes | %d gaps over 1 s | alert offsets (ms) %s%n",
                    ++clip, r.durationMs(), r.samples(), r.fixes(), r.gaps(), r.alerts());
                if (r.fixes() == 0) System.out.println("No speed fixes. The detector cannot arm.");
                if (r.durationMs() < 4000) System.out.println("Too short to confirm an impact.");
            }
        }
    }
}
