package in.crashtocare.ride;

final class Countdown {
    private long deadline=-1;
    private boolean diallerOpen;
    boolean awaitingConfirmation() { return diallerOpen; }
    void handOff() { deadline=-1; diallerOpen=true; }
    boolean pending() { return deadline>=0; }
    void begin(long now) { if (!pending() && !diallerOpen) deadline=now+20000; }
    int seconds(long now) { return (int)Math.max(0,(deadline-now+999)/1000); }
    boolean expire(long now) {
        if (!pending() || now<deadline) return false;
        cancel();
        return true;
    }
    void cancel() { deadline=-1; diallerOpen=false; }
}
