package in.crashtocare.ride;

/** Screen choices are independent of the running foreground service. */
enum RideScreen {
    RIDE("Ride"), PRACTICE("Practice"), SETUP("Setup");
    final String label;
    RideScreen(String label) { this.label = label; }

    RideScreen visible(boolean hazard, boolean riding, boolean drill) {
        if (hazard || (riding && this == PRACTICE)) return RIDE;
        if (drill && !riding) return PRACTICE;
        return this;
    }

    static String headline(boolean active, boolean motion, boolean gps, boolean speed) {
        if (!active) return "Before you ride";
        if (!motion) return "Waiting for motion";
        if (!gps) return "Waiting for GPS";
        if (!speed) return "Waiting for speed";
        return "Monitoring ride";
    }
}
