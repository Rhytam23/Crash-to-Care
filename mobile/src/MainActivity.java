package in.crashtocare.ride;

import android.Manifest;
import android.app.Activity;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.graphics.drawable.*;
import android.location.Location;
import android.net.Uri;
import android.speech.tts.TextToSpeech;
import android.media.AudioManager;
import android.media.ToneGenerator;
import android.os.*;
import android.text.InputType;
import android.view.*;
import android.widget.*;
import org.json.JSONObject;
import java.util.Locale;

public final class MainActivity extends Activity {
    static final int GREEN=0xff086052, DARK=0xff0b3536, PAPER=0xfff2f6f5,
        INK=0xff17332c, GREY=0xff485e57, YELLOW=0xffffcf65, RED=0xffaa2d21, WHITE=0xffffffff;
    final Handler ui=new Handler(Looper.getMainLooper());
    ScrollView scroll;
    LinearLayout root,alert,options,practice;
    TextView status,readings,notice,alertTitle,alertNote,result,contactNote;
    Button toggle,share,contact,practiceButton,practiceCancel;
    EditText number;
    CheckBox emulator,record;
    TextView reportView;
    Button copyReport,clearReport,retry;
    LinearLayout reportCard;
    long nextReportRefresh;
    boolean previousRide,failedDrill;
    String reportText;
    boolean wasAlert,uploading;
    Countdown exercise=new Countdown();
    Spinner scenarios;
    Simulation clip;
    long clipStart;
    boolean simulateOutage;
    int practiceKind=-1;
    Button replay;
    TextView labHint;

    TextToSpeech preview;
    ToneGenerator sound;
    Button soundTest;
    boolean voiceReady;
    int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    GradientDrawable round(int color,int radius){
        GradientDrawable bg=new GradientDrawable();bg.setColor(color);bg.setCornerRadius(dp(radius));return bg;
    }
    void add(LinearLayout p,View v,int gap){
        LinearLayout.LayoutParams params=new LinearLayout.LayoutParams(-1,-2);
        params.topMargin=dp(gap);p.addView(v,params);
    }
    LinearLayout card(int color){
        LinearLayout p=new LinearLayout(this);p.setOrientation(LinearLayout.VERTICAL);
        p.setPadding(dp(18),dp(12),dp(18),dp(18));p.setBackground(round(color,19));add(root,p,14);return p;
    }
    TextView text(LinearLayout p,String label,int size,int color,boolean bold){
        TextView t=new TextView(this);t.setText(label);t.setTextSize(size);t.setTextColor(color);
        if(bold)t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setLineSpacing(0,1.08f);add(p,t,7);return t;
    }
    Button button(LinearLayout p,String label,int color,View.OnClickListener click){
        Button b=new Button(this);b.setText(label);b.setTextSize(16);b.setAllCaps(false);
        b.setTypeface(Typeface.DEFAULT_BOLD);b.setTextColor(color==YELLOW?DARK:WHITE);
        b.setBackgroundTintList(null);b.setBackground(new RippleDrawable(android.content.res.ColorStateList.valueOf(0x40ffffff),round(color,13),null));b.setMinHeight(dp(54));
        b.setPadding(dp(10),dp(10),dp(10),dp(10));b.setOnClickListener(click);add(p,b,12);return b;
    }
    RideScreen page=RideScreen.RIDE;
    LinearLayout navigation,ride,help;
    final Button[] tabs=new Button[RideScreen.values().length];
    Button dismiss,settings,locationSettings;
    ProgressBar timer;
    TextView explanation,drillClock;

    void buildNavigation(){
        navigation=new LinearLayout(this);
        navigation.setOrientation(LinearLayout.HORIZONTAL);
        navigation.setBaselineAligned(false);
        navigation.setBackground(round(WHITE,16));
        navigation.setPadding(dp(4),dp(4),dp(4),dp(4));
        add(root,navigation,12);
        for(RideScreen item:RideScreen.values()){
            Button tab=new Button(this);
            tab.setAllCaps(false);
            tab.setText(item.label);
            tab.setTextSize(15);
            tab.setTypeface(Typeface.DEFAULT_BOLD);
            tab.setMinWidth(0);
            tab.setMinHeight(dp(48));
            tab.setPadding(dp(2),dp(8),dp(2),dp(8));
            tab.setBackgroundTintList(null);
            tab.setOnClickListener(v->{
                if(item!=RideScreen.SETUP && number.hasFocus()){
                    number.clearFocus();
                    getSystemService(android.view.inputmethod.InputMethodManager.class)
                        .hideSoftInputFromWindow(number.getWindowToken(),0);
                }
                page=item;
                refresh();
                scroll.scrollTo(0,0);
            });
            navigation.addView(tab,new LinearLayout.LayoutParams(0,-2,1));
            tabs[item.ordinal()]=tab;
        }
    }

    void layoutPage(boolean active,boolean hazard,boolean drill){
        page=page.visible(hazard,active,drill);
        visible(navigation,!hazard);
        visible(ride,!hazard && page==RideScreen.RIDE);
        visible(help,page==RideScreen.RIDE);
        visible(options,page==RideScreen.SETUP);
        visible(practice,page==RideScreen.PRACTICE);
        visible(explanation,!hazard && page==RideScreen.RIDE);
        visible(reportCard,!hazard && page==RideScreen.RIDE && reportText!=null);
        for(RideScreen item:RideScreen.values()){
            Button tab=tabs[item.ordinal()];
            boolean selected=item==page;
            boolean enabled=(!active || item!=RideScreen.PRACTICE) && (!drill || selected);
            if(tab.getTag()==null || tab.isSelected()!=selected || tab.isEnabled()!=enabled){
                tab.setTag(item);
                tab.setSelected(selected);
                tab.setEnabled(enabled);
                tab.setBackground(round(selected?GREEN:WHITE,12));
                tab.setTextColor(selected?WHITE:enabled?INK:GREY);
                tab.setAlpha(enabled?1f:.6f);
            }
        }
    }

    static void visible(View v,boolean show){
        int value=show?View.VISIBLE:View.GONE;
        if(v.getVisibility()!=value)v.setVisibility(value);
    }

    static void updateText(TextView view,String value){
        if(!android.text.TextUtils.equals(view.getText(),value))view.setText(value);
    }

    void deleteReport(){
        if(Ride.active!=null || reportText==null)return;
        String selected=reportText;
        new android.app.AlertDialog.Builder(this)
            .setTitle("Delete this field report?")
            .setMessage("The saved summary will be removed from this phone.")
            .setNegativeButton("Keep",null)
            .setPositiveButton("Delete",(dialog,which)->{
                SharedPreferences prefs=getSharedPreferences(Ride.STORE,MODE_PRIVATE);
                if(Ride.active!=null || !selected.equals(prefs.getString(Ride.SUMMARY,null)))return;
                prefs.edit().remove(Ride.SUMMARY).apply();
                nextReportRefresh=0;
                refresh();
            }).show();
    }

    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        scroll=new ScrollView(this);scroll.setBackgroundColor(PAPER);
        root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(16),dp(10),dp(16),dp(38));scroll.addView(root);
        if(Build.VERSION.SDK_INT>=35){
            scroll.setOnApplyWindowInsetsListener((v,w)->{
                android.graphics.Insets i=w.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
                v.setPadding(i.left,i.top,i.right,i.bottom);return w;
            });
        }
        setContentView(scroll);
        text(root,"Crash-to-Care",24,DARK,true);
        text(root,"India  /  Prototype  /  No automatic calls",14,GREY,true);
        buildNavigation();
        alert=card(RED);alert.setVisibility(View.GONE);
        alertTitle=text(alert,"Possible crash",28,WHITE,true);
        alertNote=text(alert,"",16,WHITE,false);
        dismiss=button(alert,"I'm OK · Stop alarm",DARK,v->{if(Ride.active!=null)Ride.active.resetAlert();refresh();});
        ride=card(DARK);
        status=text(ride,"Ride mode off",26,WHITE,true);
        readings=text(ride,"",15,WHITE,false);
        record=new CheckBox(this);
        record.setText("Record field test");
        record.setTextColor(WHITE);
        record.setMinHeight(dp(48));
        record.setButtonTintList(android.content.res.ColorStateList.valueOf(YELLOW));
        add(ride,record,6);
        record.setOnClickListener(v->refresh());
        toggle=button(ride,"Start ride",YELLOW,v->{
            if(Ride.active!=null)stopService(new Intent(this,Ride.class));else startRide();
        });
        notice=text(ride,"",15,YELLOW,false);
        settings=button(ride,"App permissions",GREEN,v->launch(new Intent(
            android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName()))));
        locationSettings=button(ride,"Location settings",GREEN,v->launch(new Intent(
            android.provider.Settings.ACTION_LOCATION_SOURCE_SETTINGS)));
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        help=card(WHITE);
        text(help,"Emergency dialler",22,INK,true);
        text(help,"These are real numbers. Confirm the call in your phone app.",15,GREY,false);
        button(help,"112  ·  Emergency",RED,v->dial("112"));
        button(help,"1033  ·  National Highways",GREEN,v->dial("1033"));
        contact=button(help,"Call my contact",DARK,v->{String n=contactNumber();if(n!=null)dial(n);});
        share=button(help,"Share current GPS location",GREEN,v->shareFix());
        reportCard=card(WHITE);
        text(reportCard,"Field report",20,INK,true);
        reportView=text(reportCard,"",15,INK,false);
        reportView.setTextIsSelectable(true);
        copyReport=button(reportCard,"Copy summary",GREEN,v->{
            if(reportText==null)return;
            getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Ride summary",reportText));
            Toast.makeText(this,"Summary copied",Toast.LENGTH_SHORT).show();
        });
        clearReport=button(reportCard,"Delete saved summary",DARK,v->deleteReport());
        options=card(WHITE);
        text(options,"Emergency contact",20,INK,true);
        text(options,"Optional. The number stays in this session and may clear on rotation or exit.",15,GREY,false);
        number=new EditText(this);number.setHint("Indian mobile number");number.setTextColor(INK);
        number.setMinHeight(dp(52));number.setInputType(InputType.TYPE_CLASS_PHONE);number.setSaveEnabled(false);
        number.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);add(options,number,6);
        contactNote=text(options,"",14,GREY,false);
        text(options,"For unattended car crash calling, check whether your phone supports a built-in safety feature. This app cannot turn it on.",14,GREY,false);
        button(options,"Pixel safety instructions",GREEN,v->launch(new Intent(Intent.ACTION_VIEW,Uri.parse("https://support.google.com/pixelphone/answer/7055029?hl=en-in"))));
        button(options,"Return to ride",DARK,v->{page=RideScreen.RIDE;refresh();scroll.scrollTo(0,0);});
        practice=card(WHITE);
        text(practice,"Simulation Lab",22,INK,true);
        text(practice,"Synthetic motion only. No GPS or calls. A detection starts a 20-second practice countdown.",15,GREY,false);
        scenarios=new Spinner(this);
        scenarios.setAdapter(new ArrayAdapter<String>(this,android.R.layout.simple_spinner_dropdown_item,Simulation.NAMES));
        scenarios.setMinimumHeight(dp(54));
        scenarios.setContentDescription("Synthetic scenario");
        add(practice,scenarios,8);
        replay=button(practice,"Play sensor trace",GREEN,v->{
            if(Ride.active!=null||uploading||exercise.pending()||clip!=null)return;
            failedDrill=false;
            practiceKind=scenarios.getSelectedItemPosition();
            simulateOutage=practiceKind==3;
            clip=new Simulation(practiceKind,-1);
            clipStart=Ride.now();
            result.setText("Practice only. Keep this screen open.");
            refresh();
        });
        emulator=new CheckBox(this);emulator.setText("Use Android emulator instead of USB");emulator.setTextColor(INK);add(practice,emulator,6);
        emulator.setMinHeight(dp(48));
        drillClock=text(practice,"",24,DARK,true);
        timer=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
        timer.setMax(20);
        timer.setProgressTintList(android.content.res.ColorStateList.valueOf(GREEN));
        add(practice,timer,6);
        practiceButton=button(practice,"Run 20-second drill",GREEN,v->{
            if(Ride.active!=null||uploading||exercise.pending())return;
            failedDrill=false;
            practiceKind=-1;
            simulateOutage=false;
            exercise.begin(Ride.now());result.setText("Practice only. Keep this screen open.");refresh();
        });
        practiceCancel=button(practice,"Cancel drill",DARK,v->{clip=null;exercise.cancel();result.setText("Cancelled. No report sent.");refresh();});
        result=text(practice,"",15,INK,false);
        result.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        retry=button(practice,"Retry simulated report",GREEN,v->{
            if(failedDrill && !uploading && !exercise.pending() && Ride.active==null)upload();
        });
        labHint=text(practice,"USB dashboard at km 68. The 20-second drill skips sensor playback. For a simulated outage, choose Retry to reconnect.",14,GREY,false);
        soundTest=button(practice,"Test alarm and voice",DARK,v->testSound());
        explanation=text(root,"Detection is experimental. Location and motion sampling use battery. Stop monitoring when your ride ends.",14,GREY,false);
        refresh();
    }
    void testSound(){
        result.setText("Practice only. Check alarm volume and speech settings if silent.");
        try{
            if(sound==null)sound=new ToneGenerator(AudioManager.STREAM_ALARM,65);
            sound.startTone(ToneGenerator.TONE_PROP_BEEP,250);
        }catch(RuntimeException ignored){}
        if(voiceReady){speakTest();return;}
        soundTest.setEnabled(false);
        try{
            preview=new TextToSpeech(this,status->runOnUiThread(()->{
                if(preview==null||isDestroyed())return;
                soundTest.setEnabled(true);
                voiceReady=status==TextToSpeech.SUCCESS &&
                    (preview.setLanguage(new Locale("en","IN"))>=0||preview.setLanguage(Locale.ENGLISH)>=0);
                if(voiceReady)speakTest();
                else {
                    result.setText("No English speech engine available. Only the alarm tone can play.");
                    preview.shutdown();preview=null;
                }
            }));
        }catch(RuntimeException ex){soundTest.setEnabled(true);result.setText("Speech unavailable.");}
    }
    void speakTest(){
        preview.speak("Practice only. This is a test of the rider alarm.",TextToSpeech.QUEUE_FLUSH,null,"test");
    }
    protected void onDestroy(){
        if(preview!=null){preview.stop();preview.shutdown();preview=null;}
        if(sound!=null)sound.release();
        super.onDestroy();
    }
    boolean granted(String p){return checkSelfPermission(p)==PackageManager.PERMISSION_GRANTED;}
    boolean permissions(){
        return granted(Manifest.permission.ACCESS_FINE_LOCATION) &&
            (Build.VERSION.SDK_INT<33 || granted(Manifest.permission.POST_NOTIFICATIONS));
    }
    void startRide(){
        if(!permissions()){
            String[] p={Manifest.permission.ACCESS_COARSE_LOCATION,Manifest.permission.ACCESS_FINE_LOCATION};
            if(Build.VERSION.SDK_INT>=33)p=new String[]{p[0],p[1],Manifest.permission.POST_NOTIFICATIONS};
            requestPermissions(p,50);return;
        }
        try {
            startForegroundService(new Intent(this,Ride.class).setAction(Ride.START).putExtra(Ride.RECORD,record.isChecked()));
        } catch(RuntimeException e){Ride.failure="Android could not start monitoring. Check permissions.";}
    }
    public void onRequestPermissionsResult(int code,String[] p,int[] result){
        super.onRequestPermissionsResult(code,p,result);
        if(code==50 && permissions())startRide();
        else Ride.failure="Grant precise location and notifications in Settings to start.";
    }
    String contactNumber(){
        String s=number.getText().toString().replaceAll("[ ()-]","").replaceFirst("^\\+91","");
        return s.matches("[6-9][0-9]{9}")?"+91"+s:null;
    }
    void dial(String n){
        Intent dialler=new Intent(Intent.ACTION_DIAL,Uri.fromParts("tel",n,null));
        try {
            startActivity(dialler);
            if(Ride.active!=null)Ride.active.diallerOpened();
        } catch(ActivityNotFoundException ex) {
            Toast.makeText(this,"No dialler available on this device.",Toast.LENGTH_LONG).show();
        }
    }
    void launch(Intent i){
        try{startActivity(i);}catch(ActivityNotFoundException ex){Toast.makeText(this,"No compatible phone or sharing app.",Toast.LENGTH_LONG).show();}
    }
    Location fresh(){
        Location l=Ride.active==null?null:Ride.active.position;
        if(l==null)return null;
        long age=Ride.now()-l.getElapsedRealtimeNanos()/1000000L;
        return age>=0&&age<=30000?l:null;
    }
    void shareFix(){
        Location l=fresh();
        if(l==null){Toast.makeText(this,"No recent position",Toast.LENGTH_SHORT).show();return;}
        String link=String.format(Locale.US,"My GPS location (accuracy about %.0f m): https://maps.google.com/?q=%.6f,%.6f",l.getAccuracy(),l.getLatitude(),l.getLongitude());
        launch(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,link),"Share your position"));
    }
    void advanceClip(){
        if(clip==null)return;
        int elapsed=(int)Math.min(Simulation.END,Ride.now()-clipStart);
        clip.advance(elapsed);
        updateText(drillClock,String.format(Locale.US,"%.1f s   /   %.0f km/h   /   %.2f g",
            elapsed/1000.0,clip.kmh,elapsed>=3000 && elapsed<3400?clip.peak:clip.g));
        timer.setMax(Simulation.END);
        timer.setProgress(elapsed);
        if(clip.alert>=0){
            exercise.begin(Ride.now());
            result.setText(clip.kind==9?"False alarm after a simulated pothole and stop. Cancel to prevent upload.":
                "Detected at 7 s. A simulated report will follow unless cancelled.");
            clip=null;
        }else if(elapsed==Simulation.END){
            result.setText(clip.kind<4?"Missed simulated collision. No report sent.":"No alert. Trace finished without sending a report.");
            clip=null;
        }
    }
    void refresh(){
        Ride r=Ride.active;
        boolean active=r!=null, hazard=active&&(r.urgent||r.countdown.pending());
        alert.setVisibility(hazard?View.VISIBLE:View.GONE);
        if(hazard){
            boolean review=r.countdown.awaitingConfirmation();
            alertTitle.setText(review?"SOS still open":r.urgent?"Help needed":"Possible crash · "+r.countdown.seconds(Ride.now())+" s");
            alertNote.setText(review?"Alarm muted. We cannot tell whether a call connected. Confirm help was reached or try again.":r.urgent?"No call placed. Tap 112 and confirm in the dialler.":"Cancel if safe. When time runs out, the phone tries to ask nearby people for help.");
            updateText(dismiss,review?"Close SOS after confirming help":"I'm OK · Stop alarm");
            if(!wasAlert){
                number.clearFocus();
                getSystemService(android.view.inputmethod.InputMethodManager.class)
                    .hideSoftInputFromWindow(number.getWindowToken(),0);
                scroll.post(()->{
                    scroll.scrollTo(0,0);
                    alertTitle.announceForAccessibility(alertTitle.getText());
                });
            }
        }
        wasAlert=hazard;
        record.setVisibility(active?View.GONE:View.VISIBLE);
        if(previousRide!=active || Ride.now()>=nextReportRefresh){
            boolean ended=previousRide && !active;
            previousRide=active;
            if(ended)record.setChecked(false);
            nextReportRefresh=Ride.now()+1000;
            reportText=active?r.reportText(false):getSharedPreferences(Ride.STORE,MODE_PRIVATE).getString(Ride.SUMMARY,null);
            updateText(reportView,reportText==null?"":reportText);
            copyReport.setVisibility(active?View.GONE:View.VISIBLE);
            clearReport.setVisibility(active?View.GONE:View.VISIBLE);
        }
        Location l=fresh();
        share.setVisibility(l!=null?View.VISIBLE:View.GONE);
        contact.setVisibility(contactNumber()==null?View.GONE:View.VISIBLE);
        contactNote.setText(number.length()==0?"":contactNumber()==null?"Enter 10 digits, starting with 6 to 9.":"Your contact is available under Ride.");
        boolean motion=active && r.lastMotion>=0 && Ride.now()-r.lastMotion<1000;
        boolean speed=l!=null && l.hasSpeed();
        updateText(status,RideScreen.headline(active,motion,l!=null,speed));
        String gps=l==null?"No recent GPS fix":l.hasAccuracy()?"GPS accuracy ~"+Math.round(l.getAccuracy())+" m":"GPS fix available";
        String sample=speed?Math.round(l.getSpeed()*3.6)+" km/h":"Speed unavailable";
        updateText(readings,active?(motion?"Motion active":"Motion delayed")+"  ·  "+sample+"\n"+gps:
            "Allow precise location and notifications. Keep your alarm volume on.");
        String problem=Ride.failure==null?"":Ride.failure;
        String guidance=active?"20 seconds to cancel a possible crash alert. Stop the ride before practising.":
            !problem.isEmpty()?problem:record.isChecked()?"Saves a local summary and replaces your last report. No coordinates.":"";
        visible(notice,!guidance.isEmpty());
        updateText(notice,guidance);
        visible(settings,!active && !problem.isEmpty() && !problem.contains("GPS"));
        visible(locationSettings,(!active && problem.contains("GPS")) || (active && l==null));
        updateText(toggle,active?"Stop ride":"Start ride");
        advanceClip();
        if(exercise.expire(Ride.now())){
            if(simulateOutage){
                simulateOutage=false;
                failedDrill=true;
                result.setText("Simulated network outage. Nothing sent. Retry to use USB.");
            }else upload();
        }
        boolean pending=exercise.pending();
        boolean busy=pending || uploading || clip!=null;
        visible(scenarios,!busy);
        visible(replay,!busy);
        visible(labHint,!busy);
        toggle.setEnabled(!hazard && !busy);
        layoutPage(active,hazard,busy);
        visible(retry,failedDrill && !busy);
        visible(practiceButton,!busy);
        visible(practiceCancel,pending || clip!=null);
        visible(timer,pending || clip!=null);
        visible(drillClock,busy);
        if(pending){
            int remaining=exercise.seconds(Ride.now());
            updateText(drillClock,"Practice · "+remaining+" s");
            timer.setMax(20);
            timer.setProgress(20-remaining);
        }else if(uploading)updateText(drillClock,"Sending practice report");
        visible(soundTest,!busy);
        visible(emulator,!busy);
    }
    void upload(){
        uploading=true;
        failedDrill=false;
        retry.setVisibility(View.GONE);
        toggle.setEnabled(false);
        practiceButton.setEnabled(false);
        boolean virtual=emulator.isChecked();
        int kind=practiceKind;
        result.setText("Sending simulated report…");
        new Thread(()->{
            String description;
            boolean success=false;
            try {
                JSONObject response=new JSONObject(Practice.submit(virtual,kind));
                JSONObject route=response.getJSONObject("card").optJSONObject("routing");
                String first=route==null?"No eligible destination":route.getJSONObject("chosen").getString("name");
                description=(response.optBoolean("merged")?"Merged with earlier drill":"Demo received")+" · "+first;
                success=true;
            }catch(Exception e){description="Delivery unconfirmed. Check npm start and USB forwarding. No emergency service contacted.";}
            final String message=description;
            final boolean failed=!success;
            ui.post(()->{
                uploading=false;
                if(isDestroyed())return;
                failedDrill=failed;
                result.setText(message);
                refresh();
            });
        },"practice-upload").start();
    }
    final Runnable update=new Runnable(){public void run(){refresh();ui.postDelayed(this,300);}};
    public void onResume(){super.onResume();ui.post(update);}
    public void onPause(){
        ui.removeCallbacks(update);
        if(clip!=null||exercise.pending()){clip=null;exercise.cancel();result.setText("Drill stopped when screen closed.");}
        super.onPause();
    }
}
